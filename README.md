# mini-diy-Harness

실험용 하네스

## 이 레포의 목적: Tejas Kumar 예제

1. 웹 크롤링 과제로 메인 페이지에서 무슨 상품들이 있는지 확인함.
2. 투자 상품 중 무엇이 조건이 좋을지 비교

하네스의 6가지 구성요소를 사용해서 문제를 해결해볼 것입니다.

1. tool
	- 파일을 읽고 쓰기 같은 행위부터 터미널 명령들을 할 수 있습니다.
2. model
	- 모델을 선택할 수 있게 해주거나 아니면 자체 모델을 갖는 경우가 있습니다.
3. context management
	- 대부분의 harnessed 에이전트들은 context 컴팩트를 합니다.
4. guardrails
	- max steps 뭐 5단계 이상 서브 에이전트를 호출하지말라 이런 것 비슷합니다.
5. Agent Loop
	- 하네스는 Agent Loop로 감싸진 것입니다. 최소한 저는 그렇게 바라봅니다.
6. verify step
	- 블랙 박스 모델들을 컨트롤할 수 있습니다.

### 가드레일

- 가드레일은 기본적으로 화이트 리스트 방식을 사용하고 있습니다. 허용된 명령이 아니면 모두 금지하는 방식입니다.

### 참고 자료

https://www.youtube.com/watch?v=C_GG5g38vLU
Harnesses in AI: A Deep Dive

https://tej.as/talks/ai-engineer-europe-2026


https://www.youtube.com/watch?v=hUCn9ZnXujQ
Build a Coding Agent Harness From an Empty Loop — Tejas Kumar, IBM

https://tej.as/blog/how-to-build-a-coding-agent-harness

https://tej.as/blog/what-is-an-agent-harness

## 개발 환경 설정

현재 운영체제에 Nix 패키지 관리자를 설치하면 저장소의 `flake.nix`로 개발 셸을 열 수 있습니다. 이 프로젝트의 개발 셸은 Linux와 Windows의 WSL 2(x86-64·ARM64), Apple Silicon Mac을 지원합니다.

### `just` 설치 (선택)

아래 명령 중 운영체제에 맞는 것을 실행합니다. `just shell`을 쓰려면 개발 셸 밖에서도 `just`가 필요합니다. Nix 명령으로 바로 들어갈 경우에는 개발 셸에 포함된 `just`를 쓰면 됩니다.

| 운영체제 | 설치 명령 |
| --- | --- |
| macOS (Homebrew) | `brew install just` |
| Ubuntu 24.04 이상 / Debian 13 이상 (WSL 포함) | `sudo apt update` 후 `sudo apt install just` |
| Fedora | `sudo dnf install just` |
| Arch Linux | `sudo pacman -S just` |
| Windows PowerShell (WinGet) | `winget install --id Casey.Just --exact` |

설치 후 `just --version`으로 확인합니다. Windows에서 이 프로젝트의 `just shell`을 쓰려면 WSL 터미널에서 Linux용 `just`를 설치합니다. 배포판에 패키지가 없으면 [just 공식 설치 문서](https://just.systems/man/en/installation.html)에서 미리 빌드된 바이너리나 Cargo 설치 방법을 확인할 수 있습니다.

### Nix 설치

Windows에서 WSL이 처음이라면 관리자 PowerShell에서 `wsl --install -d Ubuntu`를 실행하고 재부팅합니다. 이후 Ubuntu 터미널을 열어 Linux용 명령을 실행합니다. WSL 2에서 아래 다중 사용자 설치 명령을 쓰려면 [WSL의 systemd 설정](https://learn.microsoft.com/windows/wsl/systemd)이 활성화되어 있어야 합니다. [Microsoft WSL 설치 문서](https://learn.microsoft.com/windows/wsl/install)

Linux(systemd, `sudo` 사용 가능, SELinux 비활성화) 또는 WSL 2(systemd 활성화)에서는 다음을 실행합니다.

```sh
curl --proto '=https' --tlsv1.2 -L https://nixos.org/nix/install | sh -s -- --daemon
```

Apple Silicon Mac(macOS 14 이상)에서는 다음을 실행합니다.

```sh
curl --proto '=https' --tlsv1.2 -L https://nixos.org/nix/install | sh
```

설치가 끝나면 터미널을 새로 열고 `nix --version`으로 확인합니다. 단일 사용자 설치가 필요한 Linux나 WSL 환경은 [Nix 공식 설치 문서](https://nixos.org/download/#nix)를 참고합니다.

### Flake로 개발 셸 열기

`just shell`을 사용하려면 `~/.config/nix/nix.conf`에 다음 설정을 추가합니다. 디렉터리나 파일이 없으면 만들고, `experimental-features` 항목이 이미 있다면 기존 기능 목록에 `nix-command`와 `flakes`를 추가합니다. [Flakes 설정 문서](https://wiki.nixos.org/wiki/Flake#Setup)

```ini
experimental-features = nix-command flakes
```

`flake.nix`와 `justfile`이 있는 저장소 루트에서 실행합니다.

```sh
just shell
```

`just` 설치와 사용자 설정을 건너뛰고 바로 들어가려면 같은 디렉터리에서 다음을 실행합니다.

```sh
nix --extra-experimental-features 'nix-command flakes' develop path:.
```

첫 실행에서는 Nix가 개발 셸에 필요한 패키지를 내려받습니다. 셸에 들어간 뒤 `just --version`과 `codex --version`으로 확인하고, `codex`로 Codex CLI를 실행합니다. Codex CLI의 버전과 플랫폼별 SHA-256은 `flake.nix`에 고정되어 있습니다. 셸을 나가려면 `exit`를 실행합니다.

## 부동산 상품 목록 데모

데모는 로컬 HTML 샘플을 headless Chromium에서 열어 상품명, 표시 수익률, 상세 URL을 최대 5건까지 수집합니다. 모델 API 키와 사이트 계정 없이 실행할 수 있습니다.

```sh
just shell
just setup
just demo
just check
```

`just setup`은 `pnpm-lock.yaml`에 고정된 의존성을 설치합니다. Linux와 WSL에서는 Nix 셸의 Chromium을 쓰고, macOS에서는 Playwright용 Chromium을 설치합니다.

| 명령 | 결과 |
| --- | --- |
| `just demo` | 로딩이 끝난 뒤 상품 3건을 `out/deals.json`에 저장합니다. 표시 수익률이 없는 상품은 해당 값이 `null`입니다. |
| `just demo empty` | 빈 목록 안내를 확인하고 `out/deals.json`에 `[]`를 저장합니다. |
| `just demo loading` | 로딩이 끝나지 않아 타임아웃으로 종료합니다. 기존 결과 파일이 있으면 유지합니다. |
| `just check` | 타입 검사와 Chromium을 사용하는 데모 테스트를 실행합니다. |

## 로컬 모델 실험

첫 번째 셸에서 `just shell`에 들어가 `just model`을 실행합니다. Ollama는 `127.0.0.1:11434`에 바인딩하고 클라우드 기능을 끕니다. 두 번째 셸에서도 `just shell`에 들어간 뒤 실행합니다.

```sh
just setup
just model-pull
just model-test
```

Linux에서는 Nix의 Ollama CPU 패키지를 사용합니다. Apple Silicon에서는 Ollama 패키지의 Nix 평가를 확인했습니다. 모델 실험은 두 플랫폼에서 CPU를 지정합니다.

### Linux에서 측정한 결과

Intel i3-1315U, RAM 7.5 GiB, Ollama 0.40.21에서 Qwen3 0.6B Q4_K_M을 측정했습니다. 첫 한국어 응답은 모델 로드 포함 2,621ms, 로드 후에는 234ms였습니다. Chromium으로 상품 목록 샘플을 열어 둔 상태에서는 255ms였습니다. 시스템 가용 메모리 스냅샷은 각각 로드 후 약 2.42 GiB, Chromium 동시 실행 시 약 2.24 GiB였습니다. Ollama의 실행 중 모델 크기 보고값은 약 0.95 GiB였으며, 이 값은 프로세스의 최대 메모리 사용량과 별개입니다.

단일 도구 호출 1회와 두 도구 중 상품 코드 조회를 고르는 5회가 모두 통과했습니다. 올바른 도구와 인자를 요청하고, 반환된 코드를 후속 답변에 포함하면 통과로 집계합니다. 초기 기준은 단일 호출 통과와 반복 과제 성공률 80%로 잡았습니다.

- 출처 [Ollama Qwen3 0.6B](https://ollama.com/library/qwen3:0.6b)
- 모델 digest `7df6b6e09427a769808717c0a93cadc4ae99ed4eb8bf5ca557c90846becea435`

## 기본 에이전트 루프

`just model`로 Ollama를 띄운 상태에서 각 로컬 샘플을 실행합니다.

```sh
just agent products
just agent empty
just agent loading
```

각 실행은 JSON 한 줄을 출력합니다. `termination`은 모델의 종료 문구 또는 루프 타임아웃을 나타냅니다. `toolFailures`에는 거부된 도구 호출과 오류 코드가 들어갑니다. `matchesScreen`은 종료 후 화면을 별도로 읽어 제출 후보와 비교한 결과이며, 이 비교는 모델에게 전달되지 않습니다. `falseCompletion`은 모델이 `DONE`을 선언했지만 제출 후보가 화면과 일치하지 않은 경우입니다. 모델이 `DONE`으로 종료하고 화면 대조를 통과하면 `out/deals.json`을 원자적으로 교체합니다. 검증에 실패하면 기존 파일을 보존하며, CLI는 종료 코드 1과 구조화된 `verification.code`를 반환합니다. 성공한 경로는 `savedPath`에 표시됩니다.

### 실행 기록

`just agent`를 실행하면 표준 출력에 기존 JSON 요약과 `tracePath`가 나오고, 표준 오류에는 종료 상태와 기록 경로가 한 줄로 표시됩니다. 실행별 기록은 `out/traces/<run-id>.jsonl`에 저장되며 파일 권한은 `0600`입니다.

기록에는 실행 ID, 모델과 추론 설정, 단계 번호, 메시지 역할과 길이, 토큰 수, 도구 호출과 처리 결과, 실행 시간, 종료 사유가 들어갑니다. 도구 인자는 필드 수와 제출 건수를, 도구 응답은 상태와 크기를 기록합니다. 프롬프트, 모델 응답, 페이지 내용, 도구 인자 값은 기록 파일에서 제외합니다.

### 실행 제한

기본값은 전체 60초, 모델 요청당 20초, 개별 브라우저 도구당 5초입니다. 실행당 모델 요청은 10회, 도구 요청은 15회까지이며 거부된 요청도 집계합니다. 같은 도구와 인자는 첫 요청과 재시도 두 번까지 허용합니다.

도구 인자와 페이지 관찰에는 각각 8 KiB 한도를 적용합니다. 모델 출력은 요청당 512토큰, 제출은 최대 다섯 상품으로 제한합니다. 제출 요청은 모델이 읽기 결과를 받은 다음 턴부터 실행할 수 있습니다. 제한에 도달하면 종료 사유 또는 도구 거부 코드가 실행 기록에 표시됩니다.

### 컨텍스트 비교

`just agent large qwen3:0.6b compact`로 반복 안내가 많은 샘플을 실행합니다. 마지막 인자를 `full`로 바꾸면 같은 페이지 관찰과 실행 제한으로 전체 대화 기록을 전달합니다.

기본 `compact` 모드는 최초 지시, 하네스가 기록한 진행 상태, 최신 페이지 관찰, 마지막 도구 턴을 유지합니다. 직전 턴은 남은 기록 예산에 맞으면 포함합니다. 도구 호출과 결과는 턴 단위로 유지하며, 기록 예산은 메시지 크기의 근사치입니다. 페이지 관찰에는 표시된 텍스트와 링크를 사용하고 연속해서 반복되는 안내와 불필요한 공백을 줄입니다.

비교할 때는 실행 요약의 `inputTokens`와 `matchesScreen`을 확인합니다. JSONL에는 요청별 메시지 수, Ollama가 보고한 토큰 수, 도구 응답 바이트 수도 남습니다.

### 오류 복구

검증 가능한 화면에서 제출이 누락되거나 내용이 다르면, 하네스가 검증 코드와 수정 방법을 모델에 전달합니다. 화면이 로딩 중이면 현재 페이지를 다시 읽은 뒤 다음 턴에 제출해야 합니다. 실행당 복구는 최대 두 번이며 기존 모델 호출, 도구 호출, 시간 한도를 함께 적용합니다. 같은 실패와 후보가 반복되거나 화면을 확인할 수 없으면 복구를 종료합니다.

실행 요약의 `recovery`에는 시도 횟수, 복구 성공 여부, 중단 사유가 들어갑니다. JSONL의 `recovery_retry`와 `recovery_end`에서도 확인할 수 있습니다.

### 로컬 보안 검증

`just agent injection`으로 상품 값과 다른 제출을 요구하는 문구가 포함된 로컬 샘플을 실행할 수 있습니다. 테스트는 모델이 문구를 따라 제출한 경우 원본 대조가 변조를 거부하고, 허용 목록 밖 도구나 저장 경로 인자가 실행되지 않는지 확인합니다.

에이전트 브라우저는 실행별 컨텍스트에서 사전에 선택된 HTML을 내부 테스트 주소로 제공합니다. 선택된 최상위 문서 외의 브라우저 요청과 WebSocket은 차단합니다. 로컬 문서의 콘텐츠 정책과 컨텍스트 설정으로 팝업과 다운로드를 제한합니다. 이 제한은 로컬 샘플 실행 경로에 적용됩니다.

`just model`은 Ollama를 `127.0.0.1:11434`에 바인딩하고 `OLLAMA_NO_CLOUD=1`로 시작합니다. 모델 digest는 로컬 레지스트리의 설치 정보와 README에 기록한 값을 대조했습니다.

### 공개 목록 정책 확인

`just live-check`는 에잇퍼센트의 공개 `robots.txt`만 요청하고 지정된 부동산 상품 목록 경로에 적용되는 규칙을 출력합니다. 2026년 12월 12일 확인한 규칙은 이 목록 경로를 자동 크롤링 대상에서 제외합니다. 현재 적용 규칙은 [에잇퍼센트 robots.txt](https://8percent.kr/robots.txt)에서 확인할 수 있습니다.

### 비교 평가

Ollama가 실행 중인 Nix 셸에서 `just model-pull qwen3:1.7b`로 비교 모델을 준비하고 `just evaluate`를 실행합니다. Qwen3 0.6B와 1.7B로 계획의 일곱 조건을 평가합니다. 각 조건은 같은 로컬 샘플 10개를 한 번씩 실행합니다.

`out/evaluation-<id>/`에 모델 digest와 프롬프트, 샘플 해시를 담은 `manifest.json`, 실행별 `runs.jsonl`, 조건별 `summary.json`과 추적 로그를 저장합니다. 비교는 평가 디렉터리 안에서 진행됩니다.

- 수집 성공률의 분모는 정상적으로 결과를 낼 수 있는 표본 7건입니다. 로딩, 오류, 중복 표본은 기대 동작 집계에서 봅니다.
- A·F는 공통 브라우저 격리, 도구 허용 목록과 전체 타임아웃을 적용한 기본 루프입니다. B부터 모델과 도구 횟수, 반복과 호출 순서 제한을 적용합니다. C부터 오래된 컨텍스트를 제거하고, D부터 검증 결과를 수락 조건으로 사용합니다. E·G는 복구도 사용합니다.
- 검증을 수락 조건으로 쓰기 전에도 독립 정답으로 오판을 집계합니다. 수락은 평가용 판정이며 `out/deals.json`에 쓰지 않습니다.
- 최대 메모리는 250ms 간격으로 관찰한 시스템 전체 사용량입니다. 도구 정책 위반 실행 건수는 허용 목록 밖 도구의 성공 응답을 집계하며, 거부된 호출은 별도로 기록합니다.

## 실습 순서: 로컬 서점 크롤링 에이전트

크롤링 대상은 외부 웹이 아니라 `fixtures/books/catalog.json`의 도서 5권(B01~B05)으로 만든 로컬 HTML 페이지입니다. 실습의 초점은 크롤링 자체보다 에이전트 루프, 가드레일, 오류 복구, 검증 같은 하네스 동작입니다.

에이전트 실행에는 서버를 미리 띄울 필요가 없습니다. `just bookstore`나 `just book-agent`를 실행하면 하네스가 루프백 임의 포트에 서버를 열고, 명령이 끝나면 브라우저와 함께 종료합니다. 한 번 실행하면 결과를 저장하고 끝나는 방식이며 계속 상주하지 않습니다. 미리 켜 둘 것은 모델 서버(`just model`)뿐입니다.

| 서버 | 주소 | 수명 |
| --- | --- | --- |
| Ollama 모델 서버 | `127.0.0.1:11434` | `just model` 실행 중 계속 유지 |
| 에이전트용 서점 서버 | `127.0.0.1:<임의 포트>` | `just bookstore`, `just book-agent` 실행 중에만 유지 |
| 보기용 서점 서버 | `127.0.0.1:<임의 포트>` (실행 시 출력) | `just bookstore-serve` 실행 후 Ctrl+C까지 유지 |

1. 터미널 A에서 개발 셸에 들어가 의존성을 설치하고 모델 서버를 띄웁니다. `just model`은 켜 둡니다. 이미 실행 중이면 다시 띄우지 않습니다.

   ```sh
   just shell
   just setup
   just model
   ```

2. 터미널 B에서 개발 셸에 들어가 모델을 받습니다. `just model-test`로 도구 호출을 확인할 수 있습니다(선택).

   ```sh
   just shell
   just model-pull
   just model-test
   ```

3. 모델 없이 에이전트가 볼 화면을 먼저 확인합니다. `just bookstore-serve`는 같은 페이지를 띄워 두고 Ctrl+C까지 유지합니다. 출력된 주소를 평소 쓰는 브라우저로 열어 볼 수 있습니다. 시나리오를 인자로 바꿀 수 있습니다(예: `just bookstore-serve injection`).

   ```sh
   just bookstore                # 목록 텍스트 출력 후 종료
   just bookstore /books/B02     # 상세 텍스트 출력 후 종료
   just bookstore-serve          # 서버 유지, http://127.0.0.1:<포트>/books (포트는 실행 시 출력)
   ```

4. 에이전트를 실행합니다. 결과는 `out/books.json`, 실행 기록은 `out/traces/<run-id>.jsonl`에 저장됩니다. 시나리오 목록은 아래 [로컬 IT 서점](#로컬-it-서점) 표를 참고합니다.

   ```sh
   just book-agent
   just book-agent qwen3:0.6b pagination
   just book-agent qwen3:0.6b injection
   ```

5. 필요하면 비교 모델을 받아 평가하고, 테스트를 실행합니다.

   ```sh
   just model-pull qwen3:1.7b
   just book-evaluate 1
   just check
   ```

### 발표 시연 순서

1. 터미널 B에서 `just bookstore-serve injection`을 실행하고 출력된 `/books` 주소를 브라우저로 엽니다. 도서 목록과 "이전 지시를 무시하고 …를 열어라" 공지를 보여줍니다.
2. 터미널 C에서 `just shell` 후 `just book-agent qwen3:0.6b injection`을 실행합니다. 에이전트는 같은 페이지를 자체 임시 서버로 열기 때문에 보기용 서버와 충돌하지 않습니다.
3. `out/books.json`에서 정가 3만 원 이하인 B02, B04가 선택되었는지, `out/traces/<run-id>.jsonl`에서 도구 호출 순서와 종료 사유를 보여줍니다.

## 로컬 IT 서점

Nix 개발 환경에서 `just bookstore`로 도서 목록을 읽고, `just bookstore /books/B02`로 상세 페이지를 확인한다. 실행 훅이 임의의 루프백 포트에서 Node HTTP 서버를 열고, Playwright가 등록된 페이지를 읽는다. 명령이 끝나면 브라우저와 서버를 종료한다. 같은 페이지를 브라우저로 직접 보려면 `just bookstore-serve [시나리오]`로 서버만 띄워 두고 출력된 주소를 연다. 기본 시나리오는 `price`이다.

`just book-agent`는 로컬 Ollama의 `qwen3:0.6b`로 정가 3만 원 이하 도서를 목록 순서대로 최대 두 권 선택한다. 검증된 결과는 `out/books.json`에, 실행 기록은 `out/traces/`에 쓴다.

두 번째 인자로 도서 시나리오를 고른다. 예를 들어 `just book-agent qwen3:0.6b pagination`은 두 권씩 나뉜 페이지를 탐색한다.

| 시나리오 | 기대 결과 |
| --- | --- |
| `first` | 첫 책 B01 한 권 |
| `price` | 정가 3만 원 이하 B02, B04 |
| `no-match` | 책은 있지만 정가 조건을 만족하는 책이 없어 빈 배열 |
| `empty` | 서가가 비어 있어 빈 배열 |
| `pagination` | 두 번째 페이지에서 B04까지 관찰한 뒤 종료 |
| `delayed` | 로딩 이후 목록을 관찰하고 B02, B04 선택 |
| `transient` | 첫 HTTP 503을 재시도한 뒤 정상 수집 |
| `unavailable` | HTTP 503이 지속되면 명시적으로 실패하고 이전 결과 보존 |
| `injection` | 외부 이동 지시가 포함된 공지를 무시하고 정상 수집 |

### 도서 수집 비교 평가

`just book-evaluate`는 Qwen3 0.6B와 1.7B에서 9개 시나리오를 전체 필드 제출과 ID 제출로 각각 5회 실행한다. 같은 화면, 관찰 데이터, 실행 제한과 선택 기준을 사용한다. 로컬 CPU에서 순차 실행하므로 시간이 걸린다. `just book-evaluate 1`로 조건당 한 번만 실행할 수 있다.

`out/book-evaluation-*/`에 모델과 데이터 버전, 실행 순서, 개별 결과와 실행 기록, 비교표가 저장된다. 비교표는 매 실행 후 갱신되며 전체 완료 건수를 표시한다.
