import { chooseMotion, ease, layout, mix, progress, sheenAt } from "../animation/timeline.js";
import { cardGeometry, placement } from "./geometry.js";
import { createCheer } from "./cheer.js";
import { createContent } from "./content.js";
import { createLights } from "./lights.js";
import { applyPalette } from "./palette.js";
import { createSymbol } from "./symbol.js";
import { createQR } from "./qr.js";

export function createStage(shell, model, preview = false) {
  const panel = shell.querySelector(".inner");
  const info = shell.querySelector(".info");
  const name = shell.querySelector(".id");
  const nameText = name.firstElementChild;
  const avatar = shell.querySelector(".face");
  const badge = shell.querySelector(".event");
  const icon = badge.querySelector(".event-icon");
  const cheer = createCheer(icon, preview);
  const symbol = createSymbol(icon.querySelector(".symbol"));
  const code = shell.querySelector(".qr");
  const qr = createQR(code, preview);
  const surfaces = shell.querySelectorAll(".surface");
  const lights = createLights(shell.querySelector(".rim"));
  const link = shell.querySelector(".mark div");
  const meta = shell.querySelector(".mark small");
  const themes = model.fields.find(field => field.id === "theme").options;
  const content = createContent(shell);
  let current, highlight;
  let scale = 1;
  let time = 0;

  function updateHighlight() {
    shell.dataset.highlight = highlight?.profileId === current?.profileId ? highlight?.target ?? "" : "";
  }

  function resize() {
    if (current) {
      const { style, cards, sequence } = current;
      const anchor = placement(style, innerWidth, innerHeight, cards, sequence);
      scale = anchor.scale;
      current.previous = undefined;
      shell.style.top = anchor.top + "px";
      shell.style.setProperty("--side", anchor.side + "px");
      draw(time);
    }
  }

  function configure(alert, restart) {
    const { profileId, style, user, sequence, counters } = alert;
    if (!sequence.duration) {
      return 0;
    }
    const themeColor = themes.find(option => option.value === style.theme).color;
    const motion = restart || current?.profileId !== profileId ? chooseMotion() : current.motion;
    const colors = applyPalette(shell, style, themeColor);
    const revealMode = style.qr === "random" ? motion.qr : style.qr;
    const dense = qr.prepare(sequence.profile ? user.url : "", revealMode);
    const cards = cardGeometry(style, dense);
    current = { profileId, user, style, colors, motion, sequence, cards };
    if (restart) {
      time = 0;
    }
    shell.hidden = false;
    shell.dataset.position = style.position;
    shell.style.setProperty("--radius", style.radius + "px");
    info.hidden = !sequence.details;
    if (sequence.details) {
      info.style.width = cards.grid.width + "px";
      info.style.top = style.padding + cards.grid.header + 4 + "px";
      info.style.gridAutoRows = cards.grid.rowHeight + "px";
      shell.style.setProperty("--cell-scale", cards.grid.scale);
    }
    cheer.prepare(sequence.event || sequence.details ? user.cheer : undefined);
    content.prepare(style, user, counters, cards, sequence.profile);
    name.style.setProperty("--nickname", colors.nickname);
    const extent = Math.max(...["event", "details", "profile"].map(key =>
      sequence[key] ? Math.max(cards[key].width, cards[key].height) : 0
    ));
    lights.prepare(style, colors.edge, extent);
    updateHighlight();
    resize();
    return sequence.duration;
  }

  function drawShell(frame, last) {
    const { style, cards } = current;
    if (frame.width !== last?.width || frame.height !== last?.height) {
      shell.style.width = frame.width + "px";
      shell.style.height = frame.height + "px";
    }
    if (frame.opacity !== last?.opacity) {
      shell.style.opacity = frame.opacity;
    }
    if (frame.dx !== last?.dx || frame.dy !== last?.dy) {
      const anchor = style.position === "top-center" ? "translateX(-50%) " : "";
      shell.style.transform = anchor + "scale(" + scale + ") translate(" + frame.dx + "px," + frame.dy + "px)";
    }
    if (frame.paper !== last?.paper) {
      code.style.opacity = frame.paper;
      panel.classList.toggle("profile", frame.paper === 1);
      // The same progress controls the paper, each gradient stop, stroke
      // and contrast shadow. Seeking backwards needs no CSS transition.
      name.style.setProperty("--blend", frame.paper);
    }
    if (frame.panelWidth !== last?.panelWidth || frame.panelHeight !== last?.panelHeight ||
        frame.panelTop !== last?.panelTop) {
      panel.style.top = frame.panelTop + "px";
      panel.style.left = (frame.width - frame.panelWidth) / 2 + "px";
      panel.style.width = frame.panelWidth + "px";
      panel.style.height = frame.panelHeight + "px";
    }
    if (frame.clip !== last?.clip) {
      panel.style.clipPath = frame.clip ?
        "inset(0 " + frame.clip + "% 0 0 round var(--panel-radius))" : "none";
    }

    const { headerScale, up, travel, exit } = frame;
    const sizes = content.scales();
    if (up !== last?.up || frame.opening !== last?.opening || frame.width !== last?.width) {
      const available = frame.startWidth - 2 * style.padding - (143 + sizes.badge) * headerScale;
      const nameScale = Math.min(headerScale, available / sizes.width, 50 * headerScale / sizes.height);
      const x = mix(style.padding + 96 * headerScale, frame.width / 2 + cards.code.nameOffset, up);
      const y = style.padding + mix(frame.header, cards.code.top - style.padding, up) / 2;
      name.style.transformOrigin = 50 * up + "% 50%";
      name.style.transform = "translate(" + x + "px," + y + "px) translate(" + -50 * up +
        "%,-50%) scale(" + mix(nameScale, sizes.profile, up) + ")";
    }
    if (frame.focus !== last?.focus) {
      nameText.style.opacity = frame.focus;
      nameText.style.filter = frame.focus < 1 ? "blur(" + 6 * (1 - frame.focus) + "px)" : "none";
    }
    if (frame.avatarX !== last?.avatarX || frame.avatarY !== last?.avatarY ||
        frame.avatarScale !== last?.avatarScale) {
      avatar.style.transform = "translate(" + frame.avatarX + "px," + frame.avatarY +
        "px) translate(-50%,-50%) scale(" + frame.avatarScale + ")";
    }
    if (travel !== last?.travel) {
      avatar.style.boxShadow = "0 0 0 " + (1.5 + 3 * travel) + "px " + (travel > 0.85 ? "var(--paper)" : "#ffffffc0");
    }
    if (frame.slide !== last?.slide || exit !== last?.exit) {
      badge.style.opacity = (1 - exit) * Math.min(1, frame.slide * 2);
      badge.style.translate = 40 * (1 - ease(frame.slide)) + "px " + -18 * exit + "px";
    }
    if (headerScale !== last?.headerScale) {
      badge.style.right = 18 * headerScale + "px";
      badge.style.transform = "translateY(-50%) scale(" + headerScale + ")";
    }
  }

  function drawAccents(frame) {
    if (frame.opacity > 0) {
      lights.draw(time, frame.width, frame.height);
    }
    nameText.style.backgroundPositionX = (50 + 50 * Math.cos(time * Math.PI / 2150)) + "%";
  }

  function draw(ms) {
    if (!current) {
      return;
    }
    const { style, sequence, colors, motion, cards, previous } = current;
    if (previous && time === ms) {
      return;
    }
    // Once the profile is fully revealed, only the rim and nickname move.
    // A seek backwards, a resize or an edit always recomputes the layout.
    const forward = previous && ms >= time;
    const holding = forward && previous.settled && ms <= sequence.exitStart;
    time = Math.min(ms, sequence.duration);
    if (holding) {
      drawAccents(previous);
      return;
    }
    const reuse = forward && time <= previous.stableUntil;
    const frame = reuse ? previous : layout(time, style, sequence, motion, cards, content.scales().avatarOffset);
    if (!reuse) {
      current.previous = frame;
      drawShell(frame, previous);
    }
    const { profileStart, detailsStart, exitStart } = sequence;
    const stage = time >= profileStart ? "profile" :
      sequence.details && time >= detailsStart ? "details" : "event";
    if (shell.dataset.stage !== stage) {
      shell.dataset.stage = stage;
    }
    if (frame.exit < 1 && frame.opacity > 0) {
      if (current.user.cheer) {
        cheer.draw(time);
      }
      if (!current.user.cheer || icon.dataset.view === "symbol") {
        symbol.draw(current.profileId, time, colors);
      }
    }
    drawAccents(frame);
    const sheen = sheenAt(time, sequence);
    if (sheen !== previous?.sheen) {
      const offset = (-110 + 220 * sheen) + "%";
      for (const surface of surfaces) {
        surface.style.setProperty("--x", offset);
      }
    }
    frame.sheen = sheen;
    if (sequence.details) {
      const opacity = frame.opening * (1 - frame.exit);
      if (opacity !== previous?.infoOpacity) {
        info.style.opacity = opacity;
      }
      frame.infoOpacity = opacity;
      if (opacity > 0) {
        const pulse = (start, length) => Math.sin(Math.PI * progress(time, start, length));
        const intensity = Math.max(pulse(100, 1480), pulse(detailsStart + 220, 1710),
          pulse(profileStart + 100, 1770), pulse(exitStart - 530, 1120));
        if (intensity !== previous?.intensity) {
          info.style.setProperty("--pulse", intensity * 0.13);
        }
        frame.intensity = intensity;
        content.drawCells(time, sequence);
      }
    }
    if (sequence.profile && frame.paper > 0 && frame.opacity > 0) {
      const reveal = progress(frame.qrTime, 0, 1210);
      qr.draw(reveal, frame.qr, colors);
      frame.settled = reveal === 1 && frame.sheen === 0 && frame.meta === 1;
    }
    if (!sequence.profile) {
      return;
    }
    if (frame.reveal !== previous?.reveal) {
      link.style.opacity = frame.reveal;
      link.style.transform = "translateY(" + 10 * (1 - frame.reveal) + "px)";
    }
    if (frame.meta !== previous?.meta) {
      meta.style.opacity = frame.meta;
    }
  }

  addEventListener("resize", resize);
  document.fonts.addEventListener("loadingdone", () => {
    if (current) {
      content.measure();
      current.previous = undefined;
      draw(time);
    }
  });

  return {
    configure,
    draw,
    highlight(message) {
      highlight = message;
      updateHighlight();
    },
    hide() {
      shell.hidden = true;
      content.release();
      symbol.release();
      lights.release();
      qr.release();
      cheer.release();
      current = undefined;
    }
  };
}
