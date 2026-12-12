# mini-diy-Harness
실험용 하네스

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
