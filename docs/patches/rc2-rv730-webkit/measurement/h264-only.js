(() => {
    if (location.hostname !== "www.youtube.com") return;
    const unsupported = (type) => /^video\/webm\b|\b(?:vp8|vp9|vp09|av1|av01)\b/i.test(type);
    const types = window[Symbol.for("imac.youtube.source-types")] = [];
    const mse = window.MediaSource;
    if (mse) {
        const supportedType = mse.isTypeSupported;
        mse.isTypeSupported = function(type) {
            return !unsupported(type) && supportedType.call(this, type);
        };
        const addBuffer = mse.prototype.addSourceBuffer;
        mse.prototype.addSourceBuffer = function(type) {
            if (!types.includes(String(type))) types.push(String(type));
            return addBuffer.call(this, type);
        };
    }
    const playbackType = HTMLMediaElement.prototype.canPlayType;
    HTMLMediaElement.prototype.canPlayType = function(type) {
        return unsupported(type) ? "" : playbackType.call(this, type);
    };
    if (window.MediaCapabilities) {
        const decodingInfo = MediaCapabilities.prototype.decodingInfo;
        MediaCapabilities.prototype.decodingInfo = function(config) {
            if (unsupported(config?.video?.contentType)) {
                return Promise.resolve({supported: false, smooth: false, powerEfficient: false});
            }
            return decodingInfo.call(this, config);
        };
    }
})();

// Read timing headers on visible YouTube H.264 segments, without copying media payloads.
(() => {
    if (location.hostname !== "www.youtube.com" || !window.MediaSource) return;
    const samples = new WeakMap();
    const fpsKey = Symbol.for("imac.youtube.mp4-fps");
    function *boxes(view, begin, end) {
        for (let offset = begin; offset + 8 <= end;) {
            const size = view.getUint32(offset);
            if (size < 8 || offset + size > end) break;
            yield {type: view.getUint32(offset + 4), body: offset + 8, end: offset + size};
            offset += size;
        }
    }
    function inspect(data, state) {
        if (state.reported) return;
        const view = data instanceof ArrayBuffer ? new DataView(data) :
            new DataView(data.buffer, data.byteOffset, data.byteLength);
        for (const box of boxes(view, 0, view.byteLength)) {
            if (box.type === 0x6d6f6f76) { // moov
                for (const track of boxes(view, box.body, box.end)) {
                    if (track.type !== 0x7472616b) continue; // trak
                    for (const child of boxes(view, track.body, track.end)) {
                        if (child.type === 0x746b6864 && child.end - child.body >= 8) { // tkhd
                            state.width = view.getUint32(child.end - 8) / 65536;
                            state.height = view.getUint32(child.end - 4) / 65536;
                        }
                        if (child.type !== 0x6d646961) continue; // mdia
                        for (const header of boxes(view, child.body, child.end)) {
                            if (header.type !== 0x6d646864) continue; // mdhd
                            state.timescale = view.getUint32(header.body + (view.getUint8(header.body) ? 20 : 12));
                        }
                    }
                }
            }
            if (box.type !== 0x6d6f6f66 || state.width !== 1920 || state.height !== 1080 || !state.timescale) continue; // moof
            for (const track of boxes(view, box.body, box.end)) {
                if (track.type !== 0x74726166) continue; // traf
                let defaultDuration;
                for (const item of boxes(view, track.body, track.end)) {
                    const flags = view.getUint32(item.body) & 0xffffff;
                    if (item.type === 0x74666864) { // tfhd
                        let pos = item.body + 8;
                        if (flags & 1) pos += 8;
                        if (flags & 2) pos += 4;
                        if (flags & 8) defaultDuration = view.getUint32(pos);
                    }
                    if (item.type !== 0x7472756e) continue; // trun
                    const count = view.getUint32(item.body + 4);
                    let pos = item.body + 8;
                    if (flags & 1) pos += 4;
                    if (flags & 4) pos += 4;
                    let duration = defaultDuration;
                    if ((flags & 0x100) && count) duration = view.getUint32(pos);
                    const fps = state.timescale / duration;
                    if (count && fps >= 10 && fps <= 120) {
                        window[fpsKey] = {fps, width: state.width, height: state.height,
                            timescale: state.timescale, sampleDuration: duration, source: "YouTube fMP4"};
                        state.reported = true;
                        return;
                    }
                }
            }
        }
    }
    const add = MediaSource.prototype.addSourceBuffer;
    MediaSource.prototype.addSourceBuffer = function(type) {
        const buffer = add.call(this, type);
        if (/^video\/mp4\b/i.test(type)) samples.set(buffer, {});
        return buffer;
    };
    const append = SourceBuffer.prototype.appendBuffer;
    SourceBuffer.prototype.appendBuffer = function(data) {
        const state = samples.get(this);
        if (state) {
            try { inspect(data, state); } catch (_) { /* Measurement must not affect playback. */ }
        }
        return append.apply(this, arguments);
    };
})();
