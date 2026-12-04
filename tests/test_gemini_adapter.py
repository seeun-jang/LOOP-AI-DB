"""Gemini adapter contract tests with a mocked HTTP transport (no DB, no real key, no cost)."""
import json

import httpx
import pytest
from fastapi import HTTPException

from backend.ai import ASSISTS, Tutor
from backend.config import Settings
from backend.models import GeneratedQuestion, Grading

KEY = 'test-key-not-a-real-secret'


def settings(**overrides):
    values = dict(database_url='postgresql://user:pw@localhost/db', jwt_secret='x' * 40, ai_provider='gemini',
                  gemini_api_key=KEY, gemini_model='gemini-test-model')
    values.update(overrides)
    return Settings(**values)


@pytest.fixture
def mock(monkeypatch):
    original = httpx.Client
    state = {'requests': [], 'handler': None}

    def install(handler):
        state['handler'] = handler

    def transport(request):
        state['requests'].append(request)
        return state['handler'](request)
    monkeypatch.setattr('backend.ai.httpx.Client', lambda **kwargs: original(transport=httpx.MockTransport(transport), **kwargs))
    monkeypatch.setattr('backend.ai.time.sleep', lambda seconds: None)
    install.requests = state['requests']
    return install


def reply(text, finish='STOP', thought=None):
    parts = ([{'text': thought, 'thought': True}] if thought else []) + [{'text': text}]
    return httpx.Response(200, json={'candidates': [{'finishReason': finish, 'content': {'role': 'model', 'parts': parts}}]})


def error(status, message, details=None):
    return httpx.Response(status, json={'error': {'code': status, 'message': message, 'details': details or []}})


def test_settings_normalize_copy_paste_values():
    value = settings(gemini_api_key=f'  {KEY}\n', gemini_model=' models/gemini-test-model \n', gemini_thinking_level='low')
    assert value.gemini_api_key == KEY and value.gemini_model == 'gemini-test-model' and value.gemini_thinking_level == 'LOW'
    with pytest.raises(ValueError):
        settings(gemini_model='')


def test_chat_sends_context_system_prompt_and_skips_thoughts(mock):
    mock(lambda request: reply('2NF는 부분 함수 종속을 제거합니다.', thought='internal reasoning'))
    tutor = Tutor(settings(gemini_thinking_level='HIGH'))
    history = [{'role': 'user', 'content': '정규화가 뭐야?'}, {'role': 'assistant', 'content': '정규화는…'},
               {'role': 'user', 'content': '2NF와 3NF 차이는?'}]
    assert tutor.chat('데이터베이스', history) == '2NF는 부분 함수 종속을 제거합니다.'
    request = mock.requests[-1]; body = json.loads(request.content)
    assert str(request.url).endswith('/v1beta/models/gemini-test-model:generateContent')
    assert request.headers['x-goog-api-key'] == KEY and KEY not in str(request.url)
    assert [row['role'] for row in body['contents']] == ['user', 'model', 'user']
    assert '데이터베이스' in body['systemInstruction']['parts'][0]['text']
    assert body['generationConfig']['thinkingConfig'] == {'thinkingLevel': 'HIGH'}
    assert body['generationConfig']['maxOutputTokens'] == 8192


def test_thinking_defaults_to_low_and_can_be_left_to_the_model(mock):
    mock(lambda request: reply('답변'))
    Tutor(settings()).chat('Python', [{'role': 'user', 'content': '질문'}])
    assert json.loads(mock.requests[-1].content)['generationConfig']['thinkingConfig'] == {'thinkingLevel': 'LOW'}
    Tutor(settings(gemini_thinking_level='')).chat('Python', [{'role': 'user', 'content': '질문'}])
    assert 'thinkingConfig' not in json.loads(mock.requests[-1].content)['generationConfig']


def test_model_without_thinking_level_falls_back_once_and_remembers(mock):
    def handler(request):
        if 'thinkingConfig' in json.loads(request.content)['generationConfig']:
            return error(400, 'Thinking level is not supported for this model.')
        return reply('기본 설정 답변')
    mock(handler)
    tutor = Tutor(settings())
    assert tutor.chat('Python', [{'role': 'user', 'content': '질문'}]) == '기본 설정 답변'
    assert tutor.chat('Python', [{'role': 'user', 'content': '다음'}]) == '기본 설정 답변'
    assert len(mock.requests) == 3  # rejected once, then never sent again


def test_assist_adds_action_instruction(mock):
    mock(lambda request: reply('쉬운 설명'))
    Tutor(settings()).assist('데이터베이스', [{'role': 'user', 'content': 'x'}, {'role': 'assistant', 'content': 'y'},
                                          {'role': 'user', 'content': '[더 쉽게 설명하기] …'}], 'easier')
    system = json.loads(mock.requests[-1].content)['systemInstruction']['parts'][0]['text']
    assert ASSISTS['easier'][2] in system


@pytest.mark.parametrize('response, code, status', [
    (error(404, 'models/gemini-test-model is not found'), 'GEMINI_MODEL_NOT_FOUND', 502),
    (error(400, 'API key not valid. Please pass a valid API key.', [{'reason': 'API_KEY_INVALID'}]), 'GEMINI_KEY_INVALID', 502),
    (error(403, 'Permission denied'), 'GEMINI_PERMISSION', 502),
    (error(429, f'Quota exceeded for {KEY}'), 'GEMINI_QUOTA', 502),
    (error(400, "Invalid value at 'contents[0].role'"), 'GEMINI_BAD_REQUEST', 502),
    (error(503, 'The model is overloaded.'), 'GEMINI_UNAVAILABLE', 502),
    (reply('', finish='SAFETY'), 'GEMINI_BLOCKED', 502),
    (httpx.Response(200, json={'promptFeedback': {'blockReason': 'SAFETY'}}), 'GEMINI_BLOCKED', 502),
    (reply('   '), 'GEMINI_EMPTY', 502),
])
def test_failures_are_diagnosable_and_never_leak_the_key(mock, response, code, status):
    mock(lambda request: response)
    with pytest.raises(HTTPException) as caught:
        Tutor(settings()).chat('Python', [{'role': 'user', 'content': '질문'}])
    assert caught.value.status_code == status and code in caught.value.detail and KEY not in caught.value.detail
    assert '저장되지 않았습니다' in caught.value.detail


def test_overload_is_retried_once(mock):
    responses = iter([error(503, 'overloaded'), reply('재시도 성공')])
    mock(lambda request: next(responses))
    assert Tutor(settings()).chat('Python', [{'role': 'user', 'content': '질문'}]) == '재시도 성공'
    assert len(mock.requests) == 2


def test_timeout_maps_to_504(mock):
    def slow(request): raise httpx.ReadTimeout('timeout', request=request)
    mock(slow)
    with pytest.raises(HTTPException) as caught:
        Tutor(settings()).chat('Python', [{'role': 'user', 'content': '질문'}])
    assert caught.value.status_code == 504 and 'AI_TIMEOUT' in caught.value.detail


def test_max_tokens_marks_partial_text_but_rejects_partial_json(mock):
    mock(lambda request: reply('긴 설명의 앞부분', finish='MAX_TOKENS'))
    tutor = Tutor(settings())
    text = tutor.chat('Python', [{'role': 'user', 'content': '질문'}])
    assert text.startswith('긴 설명의 앞부분') and '길이 제한' in text
    with pytest.raises(HTTPException) as caught:
        tutor.question('Python')
    assert 'GEMINI_TRUNCATED' in caught.value.detail


def test_question_uses_conversation_and_structured_schema(mock):
    mock(lambda request: reply('```json\n{"content":"2NF의 조건은?","answer":"부분 함수 종속 제거","explanation":"…","extra":1}\n```'))
    question = Tutor(settings()).question('데이터베이스', [{'role': 'user', 'content': '정규화 설명해 줘'},
                                                       {'role': 'assistant', 'content': '1NF, 2NF, 3NF…'}], ['이전 문제'])
    assert isinstance(question, GeneratedQuestion) and question.answer == '부분 함수 종속 제거'
    body = json.loads(mock.requests[-1].content)
    prompt = body['contents'][0]['parts'][0]['text']
    assert '정규화 설명해 줘' in prompt and '이전 문제' in prompt
    config = body['generationConfig']
    assert config['responseMimeType'] == 'application/json'
    assert config['responseJsonSchema']['required'] == ['content', 'answer', 'explanation']


def test_grading_is_semantic_and_strict_about_types(mock):
    mock(lambda request: reply('{"is_correct": true, "feedback": "의미상 같은 답입니다."}'))
    tutor = Tutor(settings())
    result = tutor.grade({'content': '각 행을 식별하는 키?', 'answer': '기본키', 'explanation': ''}, 'primary key')
    assert isinstance(result, Grading) and result.is_correct is True
    sent = json.loads(json.loads(mock.requests[-1].content)['contents'][0]['parts'][0]['text'])
    assert sent['submitted_answer'] == 'primary key' and sent['reference_answer'] == '기본키'
    for raw in ('{bad json', '{"is_correct":"true","feedback":"x"}', '[]', '{"feedback":"x"}'):
        with pytest.raises(HTTPException) as caught:
            tutor.parse(Grading, raw)
        assert 'GEMINI_FORMAT' in caught.value.detail


def test_status_uses_models_get_only(mock):
    mock(lambda request: httpx.Response(200, json={'name': 'models/gemini-test-model', 'displayName': 'Test',
                                                   'supportedGenerationMethods': ['generateContent']}))
    tutor = Tutor(settings())
    assert tutor.status()['ready'] is True
    assert mock.requests[-1].method == 'GET' and str(mock.requests[-1].url).endswith('/models/gemini-test-model')
    mock(lambda request: error(404, 'not found'))
    fresh = Tutor(settings())
    status = fresh.status()
    assert status['ready'] is False and 'GEMINI_MODEL_NOT_FOUND' in status['message']


def test_demo_mode_is_labeled_and_makes_no_http_call(mock):
    mock(lambda request: pytest.fail('demo mode must not call Gemini'))
    tutor = Tutor(settings(ai_provider='demo', gemini_api_key='', gemini_model=''))
    assert tutor.chat('Python', [{'role': 'user', 'content': '질문'}]).startswith('[데모')
    assert tutor.assist('Python', [{'role': 'user', 'content': '질문'}], 'example').startswith('[데모')
    assert tutor.status()['provider'] == 'demo'
