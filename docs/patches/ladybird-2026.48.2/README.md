# Ladybird 2026.48.2 on the 2009 iMac

Source patches for Linux x86-64 on a Core 2 Duo E7600 (Penryn, SSE4.1) with a Radeon RV730. The shared base adds VA-API H.264 decode. The next series reproduces the source changes for the RC2 Qt fullscreen build. The last patch adds the experimental OpenGL page renderer used in the RC3 comparison.

| Input | Pinned value |
| --- | --- |
| Ladybird revision | [`962a077f55ae063fd1e5ef529ac1c22a87972af5`](https://github.com/LadybirdBrowser/ladybird/commit/962a077f55ae063fd1e5ef529ac1c22a87972af5) |
| Release input | [ladybird-2026.48.2-source.tar.xz](https://download.ladybird.org/linux/2026.48.2/ladybird-2026.48.2-source.tar.xz) |
| Source archive SHA-256 | `52021acd2e2111576f90afa01c45f179f5c9b414c9a9b05e9f6be6bb706f8125` |
| Patch checksums | [SHA256SUMS](SHA256SUMS) |
| Source license | [Ladybird BSD 2-Clause license](LICENSE.ladybird) and [original notices](SOURCE-NOTICES.txt) |

## Apply in order

Verify the release archive against the hash above, unpack it, and run from the extracted source root. Set `PATCHES` to the absolute path to this bundle. The source release contains a `REVISION` file. Each `git apply --check` verifies the current stage before the next patch is applied.

```sh
(
    set -e
    export LC_ALL=C
    PATCHES=/absolute/path/to/ladybird-2026.48.2-patches
    test "$(cat REVISION)" = 962a077f55ae063fd1e5ef529ac1c22a87972af5
    (cd "$PATCHES" && sha256sum -c SHA256SUMS)

    # RC2 fullscreen. Append opengl to try the experimental renderer.
    for series in base presentation; do
        for patch in "$PATCHES/$series/"*.patch; do
            git apply --check "$patch"
            git apply "$patch"
        done
    done
)
```

For the Penryn build without the VA-API additions, apply only base 01–04. For the OpenGL build, apply `opengl/01-r600-opengl-page-painting.patch` after both series, using the same check and apply commands.

### `base/`

| Order | Patch | Change |
| --- | --- | --- |
| 01 | [Penryn build settings](base/01-penryn-build-settings.patch) | Target the CPU in the distribution preset and dependency triplet. Disable JS JIT, LTO, debug symbol generation and the upstream update check in this build. |
| 02 | [Wasm Penryn operations](base/02-wasm-penryn-ops.patch) | Provide compatible population count and signed SIMD comparison implementations. |
| 03 | [Skia Penryn dispatch](base/03-skia-penryn-dispatch.patch) | Keep the generic target at Penryn while preserving flags on Skia's CPU-dispatched files. |
| 04 | [CMake job pools](base/04-cmake-job-pools.patch) | Keep the existing linker job pool when adding the Cargo pool. |
| 05 | [VA-API startup and render node](base/05-startup.patch) | Wire the render device and feature selection into the Linux decoder helper. |
| 06 | [RV730 Mesa options](base/06-imac-mesa-options.patch) | Allow specific Radeon settings in the decoder helper's environment. |
| 07 | [FFmpeg VA-API H.264 decoder](base/07-ladybird-h264-vaapi.patch) | Decode H.264 through VA-API and transfer the decoded planes for browser use. |
| 08 | [Per-frame color metadata](base/08-frame-color-after-backend.patch) | Keep color information aligned with the actual output frame when frames are reordered. |
| 09 | [YouTube H.264 preference](base/09-youtube-h264-preference.patch) | Prefer H.264 on the exact YouTube origin when the hardware path is available. |
| 10 | [Hardware probe recovery](base/10-vaapi-probe-recovery.patch) | Let the decoder helper check FFmpeg and the render node when the startup system probe times out. |

Patch 01 is the archived build preparation script's output as a unified diff. The other patches retain their recorded bytes. Use `sha256sum -c` with the [Penryn source manifest](penryn-source.sha256) after base 04, or with the [VA-API YouTube source manifest](penryn-vaapi-youtube-source.sha256) after base 09, before applying the subsequent patches. The source replay matched both archived manifests.

### `presentation/`

| Order | Patch | Change |
| --- | --- | --- |
| 01 | [Qt Wayland SHM submission](presentation/01-qt-wayland-shm-clean.patch) | Submit the existing shared page buffer directly to the Wayland subsurface when eligible. |
| 02 | [Visible opaque canvas cache](presentation/02-canvas-visible-release.patch) | Cache the visible scaled area of a stable opaque canvas. |
| 03 | [Opaque BGRx video](presentation/03-opaque-bgrx-cpu-video.patch) | Convert supported BT.709 frames to the page's native pixel layout. |
| 04 | [Exact-size video drawing](presentation/04-native-exact-release.patch) | Avoid redundant filtering for eligible unscaled opaque video. |
| 05 | [Covered layers, C++](presentation/05-opaque-video-cpp.patch) | Carry fullscreen video occlusion information into raster painting. |
| 06 | [Covered layers, Rust](presentation/06-opaque-video-clean-rust.patch) | Skip covered background layers after checking geometry and opacity. Overlaid captions and controls remain visible. |

### `opengl/`

[r600 OpenGL page painting](opengl/01-r600-opengl-page-painting.patch) adds a native Mesa r600 EGL context for Skia Ganesh. It retains the shared page-buffer handoff and the VA-API backend. The measured build added the `gl` feature to the Linux vcpkg Skia node, kept its Vulkan feature, confirmed `GrDirectContexts::MakeGL` in the rebuilt archive, and compiled the affected C++ objects with `LADYBIRD_ENABLE_R600_GL=1`. The build used `LADYBIRD_R600_GL_PAINTING=1` at runtime.

## Build and result boundaries

The tested base used the Ladybird `Distribution` preset, Clang 23.1.5, the system Qt 6.12.1 and `RUSTFLAGS=-Ctarget-cpu=penryn`. The build entry was `python3 Meta/ladybird.py build --preset Distribution --cc clang --cxx clang++ -j 5 Ladybird`. Rebuild affected C++ and Rust components after applying the presentation patches. An EGL-enabled Skia and the compile definition above are also needed for the OpenGL variant. The historical builds used pinned dependencies and incremental relinking. The source replay verifies patch application. Binary reproducibility with a different toolchain remains untested.

The physical tests used native Wayland, a working Radeon UVD kernel driver and an r600 VA driver exposing H.264 profiles. Ladybird's VA-API path requires compatible system FFmpeg libraries and access to the render node. The tests used an iMac-specific Mesa VA build. The [RV730 WebKitGTK bundle](../rc2-rv730-webkit/README.md) has separate Mesa and Linux changes and describes its own measured configuration.

On RC2 the Qt fullscreen build used `LADYBIRD_WAYLAND_SHM_PAGE=1`, `LADYBIRD_CPU_VIDEO_OPAQUE_BGRX=1`, and `LADYBIRD_VIDEO_PIXEL_EXACT=1`. The instrumented compositor variant measured 23.75 distinct displayed images per second over 112.95 seconds on the 24 fps film. The clean build then played 1080p fullscreen for 113.80 seconds with Radeon decoding and no logged GPU resets. Its presentation fps was not measured. [RC2 diary](../../index.html#rc2-ladybird-penryn)

On RC3 the OpenGL build rendered ordinary pages with hardware acceleration. In the recorded 1080p fullscreen trial, the browser reported 370 drops out of 967 frames. Sustained 1080p fullscreen playback with that renderer remains unverified. [RC3 diary](../../index.html#rc3-imac-upgrade)
