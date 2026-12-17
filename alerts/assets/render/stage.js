import { chooseMotion, ease, layout, mix, progress, smooth } from "../animation/timeline.js";
import { cardGeometry, placement } from "./geometry.js";
import { createContent } from "./content.js";
import { createLights } from "./lights.js";
import { applyPalette } from "./palette.js";
import { createQR } from "./qr.js";

export function createStage(shell, model) {
  const panel = shell.querySelector(".inner");
  const info = shell.querySelector(".info");
  const name = shell.querySelector(".id");
  const avatar = shell.querySelector(".face");
  const badge = shell.querySelector(".event");
  const qr = createQR(shell.querySelector(".qr"));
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
      shell.style.top = anchor.top + "px";
      shell.style.setProperty("--side", anchor.side + "px");
      draw(time);
    }
  }

  function configure(profile, packet, restart) {
    const { style, user, sequence } = model.resolveAlert(profile, packet);
    if (!sequence.duration) {
      return 0;
    }
    const themeColor = themes.find(option => option.value === style.theme).color;
    const motion = restart || current?.profileId !== profile.id ? chooseMotion() : current.motion;
    const colors = applyPalette(shell, style, themeColor);
    const dense = qr.prepare(sequence.profile ? user.url : "");
    const cards = cardGeometry(style, dense);
    current = { profileId: profile.id, style, colors, motion, sequence, cards };
    if (restart) {
      time = 0;
    }
    shell.hidden = false;
    shell.dataset.position = style.position;
    shell.style.setProperty("--radius", style.radius + "px");
    info.hidden = !sequence.details;
    info.style.width = cards.grid.width + "px";
    info.style.top = style.padding + cards.grid.header + 4 + "px";
    info.style.gridAutoRows = cards.grid.rowHeight + "px";
    shell.style.setProperty("--cell-scale", cards.grid.scale);
    content.prepare(style, user, model.counters(profile, packet), cards);
    lights.prepare(style, colors.edge);
    updateHighlight();
    resize();
    return sequence.duration;
  }

  function draw(ms) {
    if (!current) {
      return;
    }
    const { style, sequence, colors, motion, cards } = current;
    time = Math.min(ms, sequence.duration);
    const frame = layout(time, style, sequence, motion, cards, content.scales().avatarOffset);
    const at = (start, duration) => progress(time, start, duration);
    const { profileStart, detailsStart, exitStart } = sequence;
    const translate = style.position === "top-center" ? "translateX(-50%) " : "";
    shell.dataset.stage = time >= profileStart ? "profile" :
      sequence.details && time >= detailsStart ? "details" : "event";
    shell.style.width = frame.width + "px";
    shell.style.height = frame.height + "px";
    shell.style.opacity = frame.opacity;
    shell.style.transform = translate + "scale(" + scale + ") translate(" + frame.dx + "px," + frame.dy + "px)";
    const pulse = (start, length) => Math.sin(Math.PI * at(start, length));
    const intensity = Math.max(
      pulse(100, 1480), sequence.details ? pulse(detailsStart + 220, 1710) : 0,
      pulse(profileStart + 100, 1770), pulse(exitStart - 530, 1120)
    );
    const sheen = smooth(at(430, 930)) - smooth(at(1580, 1800)) +
      smooth(at(profileStart - 100, 1330)) - smooth(at(exitStart - 530, 1000));
    shell.style.setProperty("--pulse", intensity * 0.13);
    shell.style.setProperty("--x", (-110 + 220 * sheen) + "%");
    shell.style.setProperty("--flow", (50 + 50 * Math.cos(time * Math.PI / 2150)) + "%");
    shell.style.setProperty("--profile", frame.paper);
    lights.draw(time, frame.width, frame.height);

    panel.classList.toggle("profile", frame.paper === 1);
    panel.style.top = frame.panelTop + "px";
    panel.style.left = (frame.width - frame.panelWidth) / 2 + "px";
    panel.style.width = frame.panelWidth + "px";
    panel.style.height = frame.panelHeight + "px";
    panel.style.clipPath = time < 450 ?
      "inset(0 " + 8 * (1 - ease(at(30, 420))) + "% 0 0 round var(--panel-radius))" : "none";

    const { headerScale, up, travel, exit } = frame;
    const sizes = content.scales();
    const available = frame.startWidth - 2 * style.padding - (143 + sizes.badge) * headerScale;
    const nameScale = Math.min(headerScale, available / sizes.width, 50 * headerScale / sizes.height);
    const focus = smooth(at(10, 310));
    name.style.left = mix(style.padding + 96 * headerScale, frame.width / 2 + cards.code.nameOffset, up) + "px";
    name.style.top = mix(style.padding + frame.header / 2, (style.padding + cards.code.top) / 2, up) + "px";
    name.style.transformOrigin = 50 * up + "% 50%";
    name.style.transform = "translate(" + -50 * up + "%,-50%) scale(" + mix(nameScale, sizes.profile, up) + ")";
    name.classList.toggle("up", up > 0.48);
    name.firstElementChild.style.opacity = focus;
    name.firstElementChild.style.filter = focus < 1 ? "blur(" + 6 * (1 - focus) + "px)" : "none";

    const avatarScale = mix(headerScale, 26 / 64 * cards.code.scale, travel) * (0.9 + 0.1 * ease(at(0, 440)));
    avatar.style.left = frame.avatarX + "px";
    avatar.style.top = frame.avatarY + "px";
    avatar.style.transform = "translate(-50%,-50%) scale(" + avatarScale + ")";
    avatar.style.boxShadow = "0 0 0 " + (1.5 + 3 * travel) + "px " + (travel > 0.85 ? "var(--paper)" : "#ffffffc0");
    const slide = at(10, 330);
    badge.style.opacity = (1 - exit) * Math.min(1, slide * 2);
    badge.style.right = 18 * headerScale + "px";
    badge.style.transform = "translateY(-50%) scale(" + headerScale + ")";
    badge.style.translate = 40 * (1 - ease(slide)) + "px " + -18 * exit + "px";
    info.style.opacity = frame.opening * (1 - exit);
    if (sequence.details) {
      content.drawCells(time, sequence);
    }
    if (sequence.profile) {
      qr.draw(progress(frame.qrTime, 0, 1210), frame.qr, colors);
    }
    const reveal = smooth(progress(frame.qrTime, 470, 530));
    link.style.opacity = reveal;
    link.style.transform = "translateY(" + 10 * (1 - reveal) + "px)";
    meta.style.opacity = smooth(progress(frame.qrTime, 700, 490));
  }

  addEventListener("resize", resize);
  document.fonts.addEventListener("loadingdone", () => {
    if (current) {
      content.measure();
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
      current = undefined;
      shell.hidden = true;
    }
  };
}
