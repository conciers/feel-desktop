// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from "vitest";
import { installPressFeedback } from "./pressFeedback";

let stop: () => void;
const down = (selector: string, button = 0) =>
  document
    .querySelector(selector)!
    .dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button }));
const pressed = () =>
  [...document.querySelectorAll("[data-pressed]")].map((e) => e.id);

beforeEach(() => {
  document.body.innerHTML =
    '<div id="row" role="button"><button id="more"><i></i></button><p></p></div><button id="off" disabled><b></b></button>';
  stop = installPressFeedback();
});
afterEach(() => stop());

it("marks the innermost control until the pointer is released", () => {
  down("i");
  expect(pressed()).toEqual(["more"]);
  window.dispatchEvent(new MouseEvent("pointerup"));
  expect(pressed()).toEqual([]);
  down("p");
  expect(pressed()).toEqual(["row"]);
});

it("lets go when the press turns into a drag, and on cleanup", () => {
  down("p");
  document.body.dispatchEvent(new Event("dragstart", { bubbles: true }));
  expect(pressed()).toEqual([]);
  down("p");
  stop();
  expect(pressed()).toEqual([]);
});

it("ignores the right button and disabled controls", () => {
  down("i", 2);
  expect(pressed()).toEqual([]);
  down("b");
  expect(pressed()).toEqual([]);
});

it("stays pressed while focus moves to the control", () => {
  down("i");
  document.querySelector("#row")!.dispatchEvent(new FocusEvent("blur"));
  expect(pressed()).toEqual(["more"]);
  window.dispatchEvent(new FocusEvent("blur"));
  expect(pressed()).toEqual([]);
});
