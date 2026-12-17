# SXIE 3.0 toolchain verification

The installed tools use the user-local `%LOCALAPPDATA%\StarX-SXIE-v3` directory. Sources were correlated to official publisher release metadata and complete SHA-256 digests. The portable PostgreSQL executable also returned a valid EnterpriseDB Authenticode signature. Free space was checked before installation.

| Package | Version and source | Verified SHA-256 |
|---|---|---|
| PostgreSQL portable Windows x64 | 17.12-4, [EDB binaries](https://www.enterprisedb.com/download-postgresql-binaries) | `a8cc32b7b87f849fe02f53a07a08f5f3fea1941bd607d347f1454e0502806a08` |
| Windows rustup installer | 1.29.3, [Rust distribution](https://static.rust-lang.org/rustup/dist/x86_64-pc-windows-msvc/rustup-init.exe.sha256) | `38027d51d69a5d05493627a0634dbea52d6cd793c8f072d2373d3f4163eec7db` |
| xwin Windows x64 | 0.10.0, [xwin official release](https://github.com/Jake-Shadle/xwin/releases/tag/0.10.0) | `96e83665ef5c1406aabd0be603a8d08e67e604f36fda630b6807ee948a614e26` |
| Rust Anything Windows MSVC CLI | 6.1.0, [official release](https://github.com/erkamyaman/rust-anything/releases/tag/v6.1.0) | `853d7f429adadeb2c99f6bd46a2e439c069f9f7f7ae97125f79bd1843be9c9d9` |
| Ubuntu Base x64 | 24.04.5, [Ubuntu Base releases](https://cdimage.ubuntu.com/ubuntu-base/releases/24.04.5/release/) | `e77b6f10c2590cef872b33ee9f635a0e3fd1f57fb074c0e52b5c7f56147a0c86` |
| Linux rustup installer | x86-64 GNU, [Rust distribution](https://static.rust-lang.org/rustup/dist/x86_64-unknown-linux-gnu/rustup-init.sha256) | `b1c8cb14e30889e7e2999e6b69e62d9e9b9ffc0f4df8180564d306d9680e6c55` |
| Linux Node | 24.14.0 x64, [Node release checksums](https://nodejs.org/dist/v24.14.0/SHASUMS256.txt) | `41cd79bb7877c81605a9e68ec4c91547774f46a40c67a17e34d7179ef11729df` |

Rustup verified the official stable components. Windows and Linux both used Rust and Cargo 1.100.1. Rust Anything 6.1.0 ran `analyze` against the five frozen TypeScript engines using the local CLI. Its output is `wave1-source-analysis.json` in the tool directory. The production integration and differential tests were implemented directly against the frozen contracts.

The verified Windows PE release addon SHA-256 was `3423788f74dc9eef2553252f8914924f00a890ff5c70ce234478ba9aa6cdebcd`. The verified Linux GNU ELF release addon SHA-256 was `ed60806bb3dad3baf32c66a24a11f76844294e13426e55dd6a0bdc62cf36e03b`. Native compatibility was established through actual addon loading and evaluation. The Windows path exercised MSVC ABI linking with LLVM and Microsoft CRT/SDK libraries. The Visual Studio installer request was rejected by automatic approval review and the full `cl.exe` toolchain was not installed. [Rust MSVC target support](https://doc.rust-lang.org/stable/rustc/platform-support/windows-msvc.html) · [Microsoft Build Tools](https://learn.microsoft.com/en-us/cpp/overview/acquire-msvc) · [N-API bindings](https://napi.rs/docs/introduction/getting-started)
