// OBS can play the native GIF directly. In the editor, decode the small
// frames once so that pause, seeking and half speed follow the timeline.
async function decodeFrames(url, signal) {
  const response = await fetch(url, { signal, referrerPolicy: "no-referrer" });
  if (!response.ok) {
    throw new Error("Cheermote unavailable");
  }
  const decoder = new ImageDecoder({ data: await response.arrayBuffer(), type: "image/gif" });
  const frames = [];
  let duration = 0;
  try {
    await decoder.tracks.ready;
    const count = decoder.tracks.selectedTrack.frameCount;
    if (!count || count > 240) {
      throw new Error("Use native GIF playback");
    }
    for (let frameIndex = 0; frameIndex < count; frameIndex++) {
      signal.throwIfAborted();
      const { image } = await decoder.decode({ frameIndex });
      duration += (image.duration || 100000) / 1000;
      frames.push({ image, end: duration });
    }
    return {
      frames, duration,
      close() {
        for (const frame of frames) {
          frame.image.close();
        }
      }
    };
  } catch (error) {
    for (const frame of frames) {
      frame.image.close();
    }
    throw error;
  } finally {
    decoder.close();
  }
}

export function createCheer(slot, preview) {
  const gif = slot.querySelector("img");
  const canvas = slot.querySelector(".cheer-frames");
  const size = 56;
  let tier, request, clip, previous;
  let clock = 0;

  function release() {
    request?.abort();
    request = undefined;
    clip?.close();
    if (canvas.width > 1) {
      canvas.width = canvas.height = 1;
    }
    clip = previous = tier = undefined;
    gif.onload = gif.onerror = null;
    gif.removeAttribute("src");
    slot.dataset.view = "symbol";
  }

  function draw(time) {
    clock = time;
    if (!clip) {
      return;
    }
    const position = time % clip.duration;
    const frame = clip.frames.find(item => position < item.end);
    if (previous !== frame) {
      const context = canvas.getContext("2d");
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(frame.image, 0, 0, canvas.width, canvas.height);
      previous = frame;
    }
  }

  async function prepare(next) {
    if (tier === next) {
      return;
    }
    release();
    if (!next) {
      return;
    }
    tier = next;
    const url = "https://d3aqoihi2n8ty8.cloudfront.net/actions/cheer/dark/animated/" + tier + "/2.gif";
    if (preview && typeof ImageDecoder === "function") {
      request = new AbortController();
      const { signal } = request;
      try {
        const decoded = await decodeFrames(url, signal);
        if (signal.aborted) {
          decoded.close();
          return;
        }
        clip = decoded;
        if (canvas.width !== size) {
          canvas.width = canvas.height = size;
        }
        draw(clock);
        slot.dataset.view = "frames";
        return;
      } catch {
        if (signal.aborted) {
          return;
        }
        clip?.close();
        clip = previous = undefined;
        // Some browser sources can display a CDN image but cannot read its bytes.
      } finally {
        if (request?.signal === signal) {
          request = undefined;
        }
      }
    }
    gif.onload = () => {
      if (tier === next && gif.naturalWidth) {
        slot.dataset.view = "gif";
      }
    };
    gif.onerror = () => {
      slot.dataset.view = "symbol";
    };
    gif.src = url;
  }

  return { prepare, draw, release };
}
