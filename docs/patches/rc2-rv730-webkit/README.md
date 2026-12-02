# YouTube at 1080p on a 2009 iMac with Radeon UVD

On Omarchy 4.6 RC2, a 4 GB iMac10,1 played a 24 fps YouTube stream fullscreen on its built-in 1920×1080 panel across three separate boots. The Radeon RV730 decoded H.264, GStreamer handed WebKit two NV12 texture planes, and Skia converted them to RGB on the GPU. WebKit passed the composited page to Wayland in shared memory. This directory contains the source changes behind that result.

| Physical iMac trial | Fullscreen video time | Presented fps | Browser-reported dropped frames | GPU resets in the trial log |
| --- | ---: | ---: | ---: | ---: |
| 45 | 122.163 s | 23.71 | 1 | 0 |
| 46 | 116.222 s | 24.01 | 0 | 0 |
| 47, WebKit Preview address bar | 122.131 s | 23.67 | 4 | 0 |

Trial 47's central 94.099 seconds delivered 2,259 presented frames, 24.01 fps and zero browser-reported drops. The median frame-callback interval was 42 ms, the 95th percentile 52 ms and the 99th percentile 71 ms. Across the trial, mean system CPU use was 57.67% of both cores combined and minimum available memory was 1,915 MiB. An earlier configuration presented 18.5 fps. The experiments measured the combined changes. The hardware event that first stopped responding in earlier freezes is still unknown.

## Source archives and application order

Use an unpacked copy of each release. Apply that component's numbered patches in ascending order using `patch -F 0 -p1` in the source root. For Linux, first apply the external panel patch linked below. Verify each component from that same root with `sha256sum -c <bundle>/<component>/patched-source.sha256`. These manifests cover every touched source file, including the panel prerequisite.

| Component | Release archive SHA-256 |
| --- | --- |
| [Linux 7.3.6](https://cdn.kernel.org/pub/linux/kernel/v7.x/linux-7.3.6.tar.xz) | `8183d475a76a0faffa92d6cd500af421f589dfd0300a0f1060bb875e11d45723` |
| [Mesa 26.2.5](https://archive.mesa3d.org/mesa-26.2.5.tar.xz) | `794b3d1729075dae7ebd47c7283b7ca0cdb5dec668f7f11cc0a5d82f6138a0a5` |
| [GStreamer gst-plugins-base 1.28.9](https://gstreamer.freedesktop.org/src/gst-plugins-base/gst-plugins-base-1.28.9.tar.xz) | `c1fda668b520e6aef763c0eb962c032c9fe52bce322e8b00c69b4e9e847bddc1` |
| [WebKitGTK 2.54.3](https://webkitgtk.org/releases/webkitgtk-2.54.3.tar.xz) | `2779c1b46f88762e8400650271ba14452dc4e30b37059981552d8b562b7d0862` |

- **Linux.** The internal panel already used choyer's panel-clock and encoder fix, SHA-256 `9568ff18262480bf76125cf89e3b50902cb93b732dd44d68609f117b18360fca`. Apply that patch from the pinned revision first. The H.264 change recognizes private compressed input and, when requested, the decoded picture buffer (DPB). It restricts these objects to VRAM during submission when the caller already prefers VRAM. The ordinary reservation, fence and validation paths still apply. Available VRAM can bound a submission. [Panel prerequisite](https://github.com/choyer/omarchy-vintage-intel-imac-fix/blob/0d5a406a312eb91c640c6137ef4e90813baa8778/patches/panel-encoder-combined.patch) · [02 H.264 placement](linux/02-rv730-h264-input.patch)
- **Mesa.** The VA driver requests VRAM for compressed input, waits for outstanding work before releasing the last decoder fence on RV730, honors the caller's flush flags with an external fence, and reports the page-aligned size when exporting a Radeon buffer. The last change in the series initially allocates up to 256 KiB for each of the four RV730 H.264 input slots. Larger frames grow the slots to hold the full padded payload. Initial allocation fell by 14.94 MiB at 1920×1088 coded size. [01 Input placement](mesa/01-rv730-bitstream-vram.patch) · [02 Fence lifetime](mesa/02-rv730-uvd-fence.patch) · [03 External flush](mesa/03-rv730-uvd-external-flush.patch) · [04 PRIME export size](mesa/04-rv730-prime-export-size.patch) · [05 Compact input](mesa/05-rv730-h264-compact-input.patch)
- **GStreamer.** An opt-in switch skips the direct EGL DMA-BUF import method in GL upload. Other upload methods remain available. [01 GL upload](gstreamer/01-gstreamer-gl-opt-out-direct-dmabuf.patch)
- **WebKitGTK.** The inherited patches handle fullscreen visibility and provide a separate optional system-memory upload experiment. The latter option was unset in these trials. The next change propagates the reported BT.709 sample range to Skia. A one-time diagnostic records the selected range. The final patch lets the standard WebKit GL video sink negotiate NV12/2D, with either a preference or a strict requirement. [01 Visibility](webkitgtk/01-webkitgtk-gstreamer-fullscreen-visibility.patch) · [02 Optional upload path](webkitgtk/02-webkitgtk-gstreamer-system-memory-upload.patch) · [03 BT.709 range](webkitgtk/03-webkitgtk-skia-bt709-sample-range.patch) · [04 Range diagnostic](webkitgtk/04-diagnostic-first-skia-range.patch) · [05 NV12 negotiation](webkitgtk/05-webkitgtk-nv12-negotiation-modes.patch)

For publication we applied all thirteen changes, including the external panel prerequisite, in order to the matching release sources with zero fuzz. Mesa patch 02 refreshes the context around an include that patch 01 added. The resulting C file matched the archived input to the original build byte for byte. Its original patch SHA-256 was `d751286a3862baa6b23a9dcc8d9390c8fb3ea8e681c0db287f0dab2e9a794602`. The other published patches retain their original bytes. Verify the files in this bundle by running `sha256sum -c SHA256SUMS` in this directory. [SHA-256 manifest](SHA256SUMS)

## Build and runtime conditions

1. Build the Radeon module against the **matching Omarchy 7.3.6-5-omarchy kernel headers, configuration and Module.symvers**. The matching kernel and headers packages were `linux-omarchy` and `linux-omarchy-headers`, version `1:7.3.6-5`. With the patched Linux source and prepared kernel build tree, the external-module target is `make -C "$KERNEL_BUILD" M="$LINUX_SOURCE/drivers/gpu/drm/radeon" modules`. The experiment used a one-boot test image, retained the normal boot entry and kept the 30-second hardware watchdog active. Use UVD firmware for the board, enable `radeon.uvd=1` and `radeon.imac_rv730_uvd_local_dpb=1`, then check the active module's parameters for `1` and `Y`.
2. Build Mesa's `r600` Gallium VA driver with H.264 decoding enabled. Expose the resulting `r600_drv_video.so` via `LIBVA_DRIVERS_PATH` for the browser only. The tested Mesa build used Meson options `-Dgallium-drivers=r600 -Dgallium-va=enabled -Dvideo-codecs=h264dec`. The browser also needs a working Radeon OpenGL/EGL stack and a GStreamer VA plugin that registers `vah264dec`. This machine used the signed Arch `gst-plugin-va 1.28.9-3` package. Check `gst-inspect-1.0 vah264dec` in the test environment.
3. Build the patched gst-plugins-base GL library with EGL, GLES/OpenGL and Wayland support. Build WebKitGTK's GTK3, libsoup 3 port with GStreamer and Skia, targeting an instruction set supported by the Core 2 CPU. The trial used Clang with `-march=x86-64 -mtune=generic` and CMake options `-DPORT=GTK -DUSE_GTK4=OFF -DUSE_SOUP2=OFF`. Stage the matching libraries and helper processes in an isolated test prefix. Check the actual WebKit web process library mappings.
4. Start a muted WebKitGTK WebView on the physical Wayland session using the process settings below. The test isolated the audio backend, selected a fake audio sink, and disabled H.264 software decoder alternatives. The address-bar trial opened a fresh ephemeral view and installed the YouTube-only codec preference at document start, before navigating. It also sampled timing metadata in the streamed MP4. [Trial codec and timing script](measurement/h264-only.js)

```sh
export GDK_BACKEND=wayland
export LIBVA_DRIVER_NAME=r600
export R600_UVD_LOCAL_BITSTREAM=1
export R600_UVD_H264_COMPACT_INPUT=1
export R600_DEBUG=nodma,nowc
export GST_GL_DISABLE_DIRECT_DMABUF=1
export WEBKIT_GST_DMABUF_SINK_DISABLED=1
export WEBKIT_GST_PREFER_NV12_2D=strict
export WEBKIT_DMABUF_RENDERER_FORCE_SHM=1
export WEBKIT_SKIA_MSAA_SAMPLE_COUNT=0
export WEBKIT_GST_ALLOW_PLAYBACK_OF_INVISIBLE_VIDEOS=1
export GST_PLUGIN_FEATURE_RANK='fakeaudiosink:MAX,alsasink:NONE,pulsesink:NONE,pipewiresink:NONE,vah264dec:MAX,vp8dec:NONE,vp9dec:NONE,av1dec:NONE,dav1ddec:NONE,avdec_h264:NONE,openh264dec:NONE'
```

Play the linked video on YouTube, select 1080p, and use the **player's fullscreen button**. Confirm the actual decoded frame size, fullscreen state and continued advancement for at least 90 seconds. The H.264 fragment clock was 12,288 ticks/s with 512 ticks per frame. At 1080p the VA decoder produced DMA-BUF NV12, and WebKit's video-sink input reported GLMemory NV12, 2D, BT.709, 24/1. The range diagnostic recorded `BT.709 limited`. Strict mode requires those texture capabilities. The observer in trial 47 measured caps without overriding them. [Caminandes 3: Llamigos on YouTube](https://www.youtube.com/watch?v=SkVqJ1SGeL0)

The trial's uncompressed Radeon module had SHA-256 `c56470394ea4d231b598cd3b43abc8a9b4c677fd2b5fad2443d958b2fabbb675`. The VA driver was `14856560ba1d17eacc36d1c60327dceb41efb989bf5f507ffda76e0d444ea21a`, libgstgl was `b359a70bbd35cd177c4619de050f082e3a98455bcd119a9e7b800f31c81f1afa`, and libwebkit2gtk-4.1 was `9918d04a454eed6b17d24dec44f1a60ae5e4c8232b065e383b538c629f1583f7`. These identify the tested binaries. Compiler and dependency differences can change local build hashes.

## Copyright and licenses

The source patches follow the licenses of the files they modify. The source notices collected from the four release archives preserve the original authors' wording and attribution. The Radeon source files carry permissive notices within the Linux kernel distribution. The two Mesa files identify the MIT license. GStreamer's GL upload and WebKit's GStreamer files use the GNU Library General Public License version 2 or later. The three coordinated graphics files modified for BT.709 carry two-clause BSD notices. [Linux notices](licenses/linux-source-notices.txt) · [Kernel COPYING](licenses/linux-COPYING.txt) · [Mesa notices](licenses/mesa-source-notices.txt) · [Mesa MIT license](licenses/mesa-MIT.txt) · [GStreamer notices](licenses/gstreamer-source-notices.txt) · [WebKit notices](licenses/webkitgtk-source-notices.txt) · [GNU Library GPL version 2](licenses/webkitgtk-Source-WebCore-LICENSE-LGPL-2.txt)
