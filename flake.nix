{
  description = "Development shell for mini-diy-Harness";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { nixpkgs, ... }:
    let
      codexVersion = "0.177.3";
      codexAssets = {
        x86_64-linux = {
          target = "x86_64-unknown-linux-musl";
          hash = "sha256-OFrSO6blyD/s09uo4B8Dsao/htGD4IKKDnr4aZ8NuFA=";
        };
        aarch64-linux = {
          target = "aarch64-unknown-linux-musl";
          hash = "sha256-osyAy4T3KSFtDFIwSss1jN5vCJmxUwa7yB6ZXs7lUAI=";
        };
        aarch64-darwin = {
          target = "aarch64-apple-darwin";
          hash = "sha256-XNf8R1K3+QQ/y78Abr47xzPHFx7lzb8Rb9Q98ZSblzY=";
        };
      };
    in
    {
      devShells = nixpkgs.lib.genAttrs (builtins.attrNames codexAssets) (system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
          asset = codexAssets.${system};
          codex = pkgs.stdenvNoCC.mkDerivation {
            pname = "codex";
            version = codexVersion;
            src = pkgs.fetchurl {
              url = "https://github.com/openai/codex/releases/download/rust-v${codexVersion}/codex-package-${asset.target}.tar.gz";
              inherit (asset) hash;
            };

            dontUnpack = true;
            dontBuild = true;
            # Preserve the upstream binaries, including their macOS signatures.
            dontFixup = true;
            installPhase = ''
              runHook preInstall
              mkdir -p "$out"
              tar -xzf "$src" -C "$out"
              test -x "$out/bin/codex"
              runHook postInstall
            '';
          };
        in
        {
          default = pkgs.mkShell ({
            packages = [ pkgs.just codex pkgs.nodejs_24 pkgs.pnpm ]
              ++ (if pkgs.stdenv.hostPlatform.isLinux
                then [ pkgs.chromium pkgs.ollama-cpu ]
                else [ pkgs.ollama ]);
          } // nixpkgs.lib.optionalAttrs pkgs.stdenv.hostPlatform.isLinux {
            PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH = "${pkgs.chromium}/bin/chromium";
          });
        });
    };
}
