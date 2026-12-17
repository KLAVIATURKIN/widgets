import { chooseMotion, ease, layout, mix, placement, progress, smooth } from "../animation/timeline.js";
import { identity } from "../events/identity.js";
import { createContent } from "./content.js";
import { createLights } from "./lights.js";
import { applyPalette } from "./palette.js";
import { createQR } from "./qr.js";

const pulses = [[100, 1480], [1280, 1710], [4250, 1770], [11700, 1120]];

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
      const anchor = placement(current.style, innerWidth, innerHeight);
      scale = anchor.scale;
      shell.style.top = anchor.top + "px";
      shell.style.setProperty("--side", anchor.side + "px");
      draw(time);
    }
  }

  function configure(profile, packet, restart) {
    const style = model.resolve(profile, packet);
    const themeColor = themes.find(option => option.value === style.theme).color;
    const user = identity(profile, packet);
    const motion = restart || current?.profileId !== profile.id ? chooseMotion() : current.motion;
    const colors = applyPalette(shell, style, themeColor);
    current = { profileId: profile.id, style, colors, motion, hasProfile: Boolean(user.url) };
    if (restart) {
      time = 0;
    }
    shell.hidden = false;
    shell.dataset.position = style.position;
    shell.style.setProperty("--radius", style.radius + "px");
    content.prepare(style, user, model.counters(profile, packet));
    lights.prepare(style, colors.edge);
    qr.prepare(user.url);
    updateHighlight();
    resize();
  }

  function draw(ms) {
    if (!current) {
      return;
    }
    time = ms;
    const { style, hasProfile, colors, motion } = current;
    const frame = layout(ms, style, hasProfile, motion);
    const at = (start, duration) => progress(ms, start, duration);
    const toProfile = (start, duration) => hasProfile ? smooth(at(start, duration)) : 0;
    const exit = toProfile(3750, 390);
    const paper = toProfile(4310, 730);
    const translate = style.position === "top-center" ? "translateX(-50%) " : "";
    shell.style.width = frame.width + "px";
    shell.style.height = frame.height + "px";
    shell.style.opacity = frame.opacity;
    shell.style.transform = translate + "scale(" + scale + ") translate(" + frame.dx + "px," + frame.dy + "px)";
    const pulse = Math.max(...pulses.map(([start, duration]) => Math.sin(Math.PI * at(start, duration))));
    const sheen = smooth(at(430, 930)) - smooth(at(1580, 1800)) + toProfile(4050, 1330) - toProfile(11700, 1000);
    shell.style.setProperty("--pulse", pulse * 0.13);
    shell.style.setProperty("--x", (-110 + 220 * sheen) + "%");
    shell.style.setProperty("--flow", (50 + 50 * Math.cos(ms * Math.PI / 2150)) + "%");
    shell.style.setProperty("--profile", paper);
    lights.draw(ms, frame.width, frame.height);

    panel.classList.toggle("profile", paper === 1);
    panel.style.top = style.padding + 54 * frame.profile + "px";
    panel.style.height = 96 + 126 * frame.profile + "px";
    panel.style.clipPath = "inset(0 " + 8 * (1 - ease(at(30, 420))) + "% 0 0 round var(--panel-radius))";
    const focus = smooth(at(10, 310));
    const up = toProfile(4100, 1050);
    const sizes = content.scales();
    name.style.left = mix(style.padding + 96, frame.width / 2, up) + "px";
    name.style.top = style.padding + 48 - 22 * up + "px";
    name.style.transformOrigin = 50 * up + "% 50%";
    name.style.transform = "translate(" + -50 * up + "%,-50%) scale(" + mix(sizes.name, sizes.profile, up) + ")";
    name.classList.toggle("up", up > 0.48);
    name.firstElementChild.style.opacity = focus;
    name.firstElementChild.style.filter = focus < 1 ? "blur(" + 6 * (1 - focus) + "px)" : "none";

    const travel = frame.travel;
    const avatarScale = mix(0.9 + 0.1 * ease(at(0, 440)), 26 / 64, travel);
    avatar.style.left = frame.avatarX + "px";
    avatar.style.top = frame.avatarY + "px";
    avatar.style.transform = "translate(-50%,-50%) scale(" + avatarScale + ")";
    avatar.style.boxShadow = "0 0 0 " + (1.5 + 3 * travel) + "px " + (travel > 0.85 ? "var(--paper)" : "#ffffffc0");
    const slide = at(10, 330);
    badge.style.opacity = (1 - exit) * Math.min(1, slide * 2);
    badge.style.translate = 40 * (1 - ease(slide)) + "px " + -18 * exit + "px";
    info.style.opacity = frame.opening * (1 - exit);
    content.drawCells(ms, hasProfile);
    qr.draw(at(5040, 1210), frame.qr, colors);
    const reveal = toProfile(5510, 530);
    link.style.opacity = reveal;
    link.style.transform = "translateY(" + 10 * (1 - reveal) + "px)";
    meta.style.opacity = toProfile(5740, 490);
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
