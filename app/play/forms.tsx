// Units with several forms: the question when one is fielded, and the switch in its panel.
import { traitIcon } from "@/lib/art";
import { unitStats } from "@/lib/game/combat";
import type { OwnedUnit } from "@/lib/game/game";
import { formName, ownTraits } from "@/lib/game/forms";
import { baseOf, formsOf, type UnitDef } from "@/lib/game/set";
import { Mark, Portrait } from "./card";
import { SkillText } from "./hud";
import type { Session } from "./session";

function Trait({ form }: { form: UnitDef }) {
  return <>{ownTraits(form).map((trait) => <Mark key={trait} url={traitIcon(trait)} />)}<span>{formName(form)}</span></>;
}

/** One card for each form. */
export function FormChoice({ session, unit }: { session: Session; unit: OwnedUnit }) {
  return formsOf(unit.id).map((form) => {
    const { attack, power } = unitStats(form.id, unit.star, unit.items);
    return (
      <button key={form.id} className="paper choice form" onClick={() => session.act((game, me) => game.takeForm(me, unit.uid, form.id))}>
        <Portrait className="scene" unit={form} />
        <strong><Trait form={form} /></strong>
        <SkillText def={form} might={{ attack, power, star: unit.star }} />
      </button>
    );
  });
}

/** Changes the form of the player's own unit. */
export function FormSwitch({ session, unit }: { session: Session; unit: OwnedUnit }) {
  const forms = formsOf(baseOf(unit.id));
  if (!forms.length || !session.atHome) return null;
  const { game, me } = session;
  return (
    <div className="forms" role="group" aria-label="Form">
      {forms.map((form) => (
        <button
          key={form.id} aria-pressed={form.id === unit.id} disabled={!game.canTakeForm(me, unit.uid)}
          onClick={() => session.act((match, player) => match.takeForm(player, unit.uid, form.id))}
        >
          <Trait form={form} />
        </button>
      ))}
    </div>
  );
}
