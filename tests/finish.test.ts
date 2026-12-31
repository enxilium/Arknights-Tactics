import assert from "node:assert/strict";
import { test } from "node:test";
import { partKind } from "../lib/finish.ts";

test("weapons and armour take the full metal finish", () => {
  for (const name of ["C_Weapon_A", "F_Red Weapon_B", "Hammer", "F_R_Kneecap", "F_L_Earring", "Head_Helmet", "B_R_A_Hand_Armor", "C_L_Shield", "F_Knife_A"])
    assert.equal(partKind(name), "gear", name);
});

test("clothing takes it only where it has no colour of its own", () => {
  for (const name of ["F_Clothes_12", "F_L_Coat", "B_R_Foot", "F_Waist", "F_Tie"]) assert.equal(partKind(name), "cloth", name);
});

test("faces, hair, hands and effects never take it", () => {
  for (const name of ["F_Hair_3", "F_Front_Hair_A_B", "Back_Hair", "F_Head", "F_Eye_L_2", "F_R_Eyebrow_Anger", "F_L_Eyewhite", "F_R_White", "F_L_Finger_A", "F_L_Fingers", "F_Mouth", "F_R_Horn", "F_Tail", "SKILL3_2", "C_FX_8", "C_EX_Skill"])
    assert.equal(partKind(name), "body", name);
});
