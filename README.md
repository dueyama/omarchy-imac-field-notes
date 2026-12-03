# Omarchy on a 2009 iMac

Field notes and patches for Omarchy on a Late 2009 iMac (iMac10,1), covering the Radeon driver, Hyprland, and browser graphics and video playback.

The stock installer showed four copies of the boot splash. R2 brought the built-in panel up at 1920×1080. We made room on the 1 TB internal disk by shrinking the High Sierra HFS+ volume, kept the original EFI and Recovery partitions, and installed Omarchy from the built-in SD slot. High Sierra booted after the first installation attempt. Its boot after the final installation is still unverified.

Read the field notes in [English](https://dueyama.github.io/omarchy-imac-field-notes/) or [日本語](https://dueyama.github.io/omarchy-imac-field-notes/ja.html).

## Patch index

| Purpose | Patch or bundle | Where it was used |
| --- | --- | --- |
| Fix the tiled image on the built-in iMac display | [Radeon panel clock and encoder patch](https://github.com/choyer/omarchy-vintage-intel-imac-fix/blob/0d5a406a312eb91c640c6137ef4e90813baa8778/patches/panel-encoder-combined.patch) | Normal iMac boot, including the [RC3 upgrade](https://dueyama.github.io/omarchy-imac-field-notes/#rc3-imac-upgrade). The patch comes from choyer’s repository. |
| Keep private H.264 input and selected decoder buffers in RV730 VRAM | [Linux Radeon H.264 patch](docs/patches/rc2-rv730-webkit/linux/02-rv730-h264-input.patch) | One-boot WebKitGTK trials on the RC2 `7.3.6-5-omarchy` kernel. Apply the panel patch first for this test configuration. |
| Fix Hyprland window borders | [Hyprland border shader patch](https://github.com/choyer/omarchy-vintage-intel-imac-fix/blob/0d5a406a312eb91c640c6137ef4e90813baa8778/hyprland/border-alpha.patch) | The iMac-specific Hyprland build, including RC3. The patch comes from choyer’s repository. |
| Reproduce the RC2 WebKitGTK fullscreen playback tests | [Mesa, GStreamer, WebKitGTK and Linux patch bundle](docs/patches/rc2-rv730-webkit/README.md) | The bundle lists the source versions, patch order, checksums, and runtime settings for the measured trials. |
| Present Chromium’s Wayland output through shared memory | [Chromium patches and build settings](#chromium-wayland-readback) | Chromium `155.0.8059.84` with the readback feature enabled. |
| Run Ladybird on the Core 2 Duo with Radeon H.264 decoding | [Ladybird 2026.48.2 source patches](docs/patches/ladybird-2026.48.2/README.md) | Pinned revision, checksums and application order for the VA-API base, RC2 fullscreen changes and experimental OpenGL renderer. |

## Chromium Wayland Readback

The patch targets Linux x86_64 with Ozone Wayland. It synchronously reads back the composited GL frame and presents it through Wayland shared memory (`wl_shm`). The feature is disabled by default. To enable it for comparison, pass `--enable-features=WaylandGLReadbackPresentation`.

| Item | Value |
| --- | --- |
| Target version | Chromium `155.0.8059.84` |
| Base commit | `5869fe313571d75152b77813cf0a4ee26a4e6df0` |
| 1. Shared-memory presentation | [wayland-gl-readback.patch](docs/patches/chromium-155.0.8059.84/wayland-gl-readback.patch) |
| Patch 1 SHA-256 | `7a60eff3abaf9aff26be1dd34f61698168af0f4f7ce65e96f83a7df9cff1defa` |
| 2. EGL configuration for the Radeon readback buffer | [readback-pbuffer-v2.patch](docs/patches/chromium-155.0.8059.84/readback-pbuffer-v2.patch) |
| Patch 2 SHA-256 | `c746ffa26d2a8a27793fc0658e51ed2a10b976168c6511a86e583f31097d389d` |
| Build settings | [args.gn](docs/patches/chromium-155.0.8059.84/args.gn) |
| Upstream copyright notice | [Chromium LICENSE](docs/patches/chromium-155.0.8059.84/LICENSE.chromium) |

Run these commands from the Chromium source tree at the base commit. Use a prepared Chromium checkout with the matching toolchain, dependencies and Linux x64 sysroot. Apply both patches in the order below. Replace `/path/to/patches` with the path to the patch and settings. [Chromium Linux build instructions](https://chromium.googlesource.com/chromium/src/+/5869fe313571d75152b77813cf0a4ee26a4e6df0/docs/linux/build_instructions.md)

```sh
(cd /path/to/patches && sha256sum -c SHA256SUMS)
git apply --check /path/to/patches/wayland-gl-readback.patch
git apply /path/to/patches/wayland-gl-readback.patch
git apply --check /path/to/patches/readback-pbuffer-v2.patch
git apply /path/to/patches/readback-pbuffer-v2.patch
mkdir -p out/imac-wayland
cp /path/to/patches/args.gn out/imac-wayland/args.gn
buildtools/linux64/gn gen out/imac-wayland --fail-on-unused-args
third_party/ninja/ninja -C out/imac-wayland chrome chrome_sandbox
```

The iMac ran Readback v2 under native Wayland with Radeon GPU compositing and WebGL enabled. In six static captures and eight scroll positions, only the pointer region differed at the test threshold. The GPU process recorded zero crashes during the test. The patched build became the default browser. The [video measurements](docs/index.html#youtube) record later H.264 test builds, the cost of full-frame readback, and the partial-readback experiment. Long-term stability is still pending.

The two patches above synchronously read back the full composited frame. A separate, opt-in experimental patch tracked changed rectangles for each shared buffer. In a local 720p clip test, the amount read fell from 1.27 GB to 0.49 GB over roughly ten seconds, and 283 checked frames matched the full-readback reference byte for byte. The matching YouTube control did not complete, so the YouTube speedup is unmeasured. The main readback bundle contains the two patches listed above. [Measurement and test limits](docs/index.html#youtube)

In the original Wayland reproduction, the sampled pixels were already stale just before DMA-BUF presentation. The first point where the pixels went stale is still unknown. GPU rendering and flush completion, buffer export and import, and compositor presentation need separate measurements. [Original reproduction](docs/index.html#chromium-wayland)

The Radeon panel correction and Hyprland border shader fix came from an earlier project. The [patch provenance](https://dueyama.github.io/omarchy-imac-field-notes/#provenance) section links to the exact revisions used here.

## Fullscreen YouTube on the Radeon RV730

On Omarchy 4.6 RC2, this 4 GB iMac played the 24 fps YouTube stream of *Caminandes 3: Llamigos* at 1920×1080 in WebKitGTK. Radeon UVD decoded H.264 and the GPU converted the video colors. The morning baseline averaged 18.5 fps over 109.9 seconds. After a reboot, the patched configuration averaged 24.01 fps over 116.22 seconds with zero browser-reported drops or logged GPU resets. A separate run from the WebKit Preview address bar averaged 23.67 fps over 122.12 seconds with four drops. All three final runs used muted audio.

The source bundle covers the Linux Radeon driver, Mesa, GStreamer and WebKitGTK. It includes application order, build inputs, test settings and checksums. The measurements cover one short film on this iMac. The cause of every earlier hang and stability over longer viewing sessions remain open.

On the usual RC2 kernel with the built-in panel fix, patched WebKitGTK and Mesa also decoded the same YouTube film at 1080p for 128 seconds without the H.264 kernel experiment. The panel capture did not return an image in that run, so full-panel coverage and color are still unverified for that configuration. The earlier trials in this bundle remain the reproduced configuration with panel captures. [Usual-kernel measurements](docs/index.html#rc2-webkit-1080p-usual-kernel)

- [Source patches, prerequisites and test settings](docs/patches/rc2-rv730-webkit/README.md)
- [Per-run measurements](docs/measurements/rc2-webkit-1080p.json)
- [English diary](https://dueyama.github.io/omarchy-imac-field-notes/#rc2-webkit-frame-pacing) · [日本語の日記](https://dueyama.github.io/omarchy-imac-field-notes/ja.html#rc2-webkit-frame-pacing)

## Ladybird on the Core 2 Duo

The iMac builds use Ladybird `2026.48.2` at revision `962a077f55ae063fd1e5ef529ac1c22a87972af5`. The changes cover the Penryn CPU baseline, Linux VA-API H.264 decoding, recovery when the startup hardware probe times out, and changes to fullscreen drawing. A separate OpenGL page compositor uses Mesa r600 through EGL. It still hands off the page through the shared bitmap path. [RC2 build and playback diary](docs/index.html#rc2-ladybird-penryn)

On RC2, the tuned Qt build with hardware video decoding and software page drawing measured 23.75 distinct displayed images per second over 112.95 seconds. On RC3, the OpenGL page-drawing build opened the Radeon render device. In the recorded 1080p fullscreen trial the browser reported 370 drops out of 967 frames. Sustained fullscreen playback with that OpenGL build remains unverified. [RC3 test results](docs/index.html#rc3-imac-upgrade)

[Ladybird patch series and application order](docs/patches/ladybird-2026.48.2/README.md)

## GitHub Pages

The publication source for `dueyama/omarchy-imac-field-notes` is `docs/` on `main`. In Pages settings, choose **Deploy from a branch**, then **`main`** and **`/docs`**. Keeping the small, versioned source patches in `docs/patches/` lets GitHub show their history and lets Pages serve the same files for direct download. [Configuring a publishing source for GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

Edit `content.json` and run `python3 build.py --site-url https://dueyama.github.io/omarchy-imac-field-notes/` to regenerate both languages with their canonical and social preview URLs. List diary chapters by date, oldest first, and keep reference material in the final chapter. The `chapters` lists set the reading order for both the article and its contents. Keep existing section IDs when moving a note so its links continue to work.

The migration starts from published version 9 (`0d8803b53c362119818809c76f2120e3817d695e`). Before updating the notice on the original site, check language switching, both photos, and the patch download on the new URL. [Original ChatGPT Sites field notes](https://omarchy-imac-field-notes.dueyama.chatgpt.site/)
