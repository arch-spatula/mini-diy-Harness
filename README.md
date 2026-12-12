# mini-diy-Harness

Qwen3 0.6B와 Playwright로 로컬 서점에서 정가 3만 원 이하 도서를 목록 순서대로 최대 두 권 고른다. [발표 자료](slides/index.html)와 [대본](slides/README.md)을 함께 볼 수 있다.

## 실행

각 터미널에서 `nix develop path:.`로 개발 셸을 연다. 처음에는 `just setup`으로 의존성을 설치한다.

1. 첫 터미널에서 `just model`로 Ollama를 실행한다.
2. 두 번째 터미널에서 처음 한 번 `just model-pull`로 모델을 받은 뒤 `just bookstore-serve`를 실행한다.
3. [도서 목록](http://127.0.0.1:4173/books)을 열고 세 번째 터미널에서 `just book-demo`를 실행한다.

[데모](src/book-demo.ts)는 단계별로 `open_page`, `read_page`, `submit_books`만 허용한다. 검증을 통과하면 하네스가 `out/books.json`을 교체한다. 테스트는 `just check`로 실행한다.

기존 상품 실험과 도서 비교 평가 코드는 커밋 `cffcde4`에 있다.
