"""Check a Gemini API key and model against the official API without printing the key.

Usage (key from the environment or .env):
    python scripts/check_gemini.py                 # list models that support generateContent
    python scripts/check_gemini.py --model ID      # check one model (metadata only, no cost)
    python scripts/check_gemini.py --model ID --generate   # one tiny real generation call
"""
import argparse
import os
import sys
from pathlib import Path

import httpx

API = 'https://generativelanguage.googleapis.com/v1beta'


def env_value(name: str) -> str:
    if os.environ.get(name):
        return os.environ[name].strip()
    dotenv = Path(__file__).resolve().parents[1] / '.env'
    if dotenv.exists():
        for line in dotenv.read_text(encoding='utf-8').splitlines():
            key, _, value = line.partition('=')
            if key.strip() == name:
                return value.strip().strip('"\'')
    return ''


def fail(response: httpx.Response, key: str):
    try:
        message = response.json().get('error', {}).get('message', '')
    except ValueError:
        message = response.text[:200]
    sys.exit(f'HTTP {response.status_code}: {message.replace(key, "***")}')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--model', default=env_value('GEMINI_MODEL'))
    parser.add_argument('--generate', action='store_true', help='send one short real request (uses quota)')
    args = parser.parse_args()
    key = env_value('GEMINI_API_KEY')
    if not key:
        sys.exit('GEMINI_API_KEY가 환경변수나 .env에 없습니다.')
    headers = {'x-goog-api-key': key}
    with httpx.Client(timeout=30) as client:
        if not args.model or not args.generate:
            names, token = [], ''
            while True:
                response = client.get(f'{API}/models', headers=headers, params={'pageSize': 1000, **({'pageToken': token} if token else {})})
                if response.status_code != 200:
                    fail(response, key)
                body = response.json()
                names += [m['name'].removeprefix('models/') for m in body.get('models', [])
                          if 'generateContent' in m.get('supportedGenerationMethods', [])]
                token = body.get('nextPageToken')
                if not token:
                    break
            print('이 키로 generateContent를 쓸 수 있는 모델:')
            for name in sorted(names):
                print('  ', name)
            if args.model:
                model = args.model.removeprefix('models/')
                print(f'\nGEMINI_MODEL={model}:', '사용 가능' if model in names else '목록에 없음 — 위 목록에서 고르세요')
        if args.model and args.generate:
            model = args.model.removeprefix('models/')
            response = client.post(f'{API}/models/{model}:generateContent', headers=headers, json={
                'contents': [{'role': 'user', 'parts': [{'text': '데이터베이스 기본키를 한 문장으로 설명해 줘.'}]}],
                'generationConfig': {'maxOutputTokens': 2048}})
            if response.status_code != 200:
                fail(response, key)
            candidate = response.json()['candidates'][0]
            text = ''.join(p.get('text', '') for p in candidate.get('content', {}).get('parts', []) if not p.get('thought'))
            print(f'generateContent 성공 ({model}, finishReason={candidate.get("finishReason")}):\n{text.strip()}')


if __name__ == '__main__':
    main()
