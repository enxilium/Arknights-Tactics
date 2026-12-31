# Amiya's three forms

Status: approved by the designer on 25 December 2026.

## Why

The designer wants Amiya to work like Lee Sin and his Stance Master trait in TFT's Set 15: field
her, choose one of three traits, and her form changes with it. Arknights already has the three
forms, each an operator with its own sprite, art, skills and battle effects.

## What the player meets

- Amiya is one 5-cost Rhodes Island unit in the shop and on the carousel. Copies combine
  whatever form they are in, and the result keeps the form that was chosen.
- The first time she is fielded, three cards ask for her form. Each shows its art, trait and skill.
- Her panel changes the form later, for free, whenever her items could be changed too: any time
  on the bench, and on the board while planning.
- If a fight starts before a choice was made, she fights in the form that suits the team, and the question stays open. A
  choice or change made during a fight counts from the next one.
- Bots take the form whose trait helps their team most, and look again before each fight.

| Form | Sprite | Trait | Range | Skill |
| --- | --- | --- | --- | --- |
| Caster | `2092_skzamy` | Caster | 4 | **Premonition of Continuation**: shatters the battlefield row by row, and it goes on hurting enemies for a while. Until 29 December 2026 she was `char_002_amiya` with Chimera. See [Amiya of the Furnace's Finale](2026-12-29-furnace-amiya-design.md). |
| Guard | `char_1001_amiya2` | Swordmaster | 1 | **Ying Xiao - Shadowless**: vanishes and slashes the weakest enemy nearby ten times. The last slash deals double as true damage. |
| Medic | `char_1037_amiya3` | Supporter | 4 | **Vision of Mercy**: hits and slows every enemy in range, then for a while her attacks deal true damage to two enemies at once. |

She also gets a trait of her own, as Shu and Reed have, so that her shop card says she is
different. It is called **Civilight Eterna**, after the crown that gives her these forms.

## Approaches

1. **Each form is a unit of its own that names the unit it belongs to (picked).** Sprites, art,
   effects, stats, skills, the editor and fights all look a unit up by its id already, so they
   need no change. The shop, the pool, copies and trait counts ask for the unit behind the form.
2. One unit with a list of forms inside it. Tidier to read, but everything that looks a unit up
   would have to be told the form as well.
3. A hidden item that swaps the trait, as emblems might one day. It cannot change the sprite,
   range or skill.

## Rules for the builder

- `formOf` on a unit names the one it belongs to. `UNITS` stays the list the shop sells.
  `ALL_UNITS` adds the forms. A form costs the same as its unit and keeps all its traits.
- Two Amiyas in different forms count once for Rhodes Island and once for each class.
- The choice is not stored as an offer. The interface asks while a fielded unit has forms and
  none is chosen, so selling or benching her leaves no question behind.
- The Guard form has no walking sprite in its default outfit. Only the carousel uses those, and
  she stands there as herself.

Not part of this: other units with forms, and the forms' other skills.
