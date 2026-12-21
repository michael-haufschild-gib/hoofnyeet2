import type { FuryAudio } from '../audio/audio';
import { VibrationButton } from './keyboard/vibration';
import './keyboard/vibration.css';
import { PaperPicture } from './paper/pictures';
import { MenuButton } from './paper/button';
import { PrizePicture } from './fury-demo';
import { KeyboardSettings } from './keyboard/settings';
import { useFuryDialog } from './keyboard/back';
import { useKeyLayout } from './keyboard/context';
import { usePadLegend } from './keyboard/description';
import { FACTORY_KEYS, mouseLabel, type KeyLayout } from '../save/keyboard';
import { useLayoutEffect, useContext } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { DeviceClass } from '../../../../packages/core/src/index';
import { venueAt } from '../sim/content/venues';
import { mutatorDef, type MutatorId } from '../sim/gear/mutators';
import { perkDef, perkName } from '../sim/gear/perks';
import { retiredPerk } from '../sim/gear/loot';
import { overtime } from '../sim/content/realms';
import { CREW_INTERVAL, gadgetPeriod } from '../sim/gear/gadgets';
import { GADGET_LEVELS, type PerkId } from '../sim/types/perk-ids';
import { powerAvailable } from '../sim/types/footwork';
import { specialCost, SPECIAL_TEETH } from '../sim/types/special';
import type { FuryState } from '../sim/types/types';
import './fury-controls.css';
import './fury-madness.css';
import './paper/gear.css';
import './paper/legend.css';
import './keyboard/settings.css';

const MOVES = [
  { name: 'HOOF', action: 'Kick left', key: 'L' },
  { name: 'POWER', action: 'Link moves', key: 'P' },
  { name: 'SPECIAL', action: 'Both sides', key: 'S' },
  { name: 'YEET', action: 'Kick right', key: 'R' },
] as const;

function useMethod(desktop: boolean, power: boolean) {
  const layout = useKeyLayout();
  const pad = usePadLegend();
  if (pad) return 'D-pad menus · A Select · B Back · Start Pause';
  if (!desktop) return 'Tap either side. Or both, you animal.';
  if (layout !== FACTORY_KEYS) return 'Use any key shown or the mouse.';
  return power
    ? 'Arrow keys, W A S D or mouse.'
    : 'Arrow keys, A W D or mouse buttons.';
}

function desktopKeys(layout: KeyLayout, key: (typeof MOVES)[number]['key']) {
  return (
    <>
      <div
        className="fury-keys"
        data-custom={layout === FACTORY_KEYS ? undefined : ''}
      >
        {layout[key].map(({ code, label }) => (
          <kbd key={code} data-wide={label.length > 1 ? '' : undefined}>
            {label}
          </kbd>
        ))}
      </div>
      <p className="fury-click" data-mouse={layout.mouse[key]}>
        <i aria-hidden="true" />
        {mouseLabel(layout.mouse[key])}
      </p>
    </>
  );
}

function MoveLegend({ desktop, power }: { desktop: boolean; power: boolean }) {
  const layout = useKeyLayout();
  const pad = usePadLegend();
  return (
    <ul
      data-pads={power ? 4 : 3}
      className={desktop || pad ? 'fury-bindings' : 'fury-bindings fury-thumbs'}
    >
      {MOVES.filter((move) => power || move.key !== 'P').map(
        ({ name, action, key }) => (
          <li key={name} data-move={name}>
            <h3>{name}</h3>
            <p>{action}</p>
            {pad ? (
              <>
                <span className="fury-pad-key">{pad[key].cap}</span>
                <span>{pad[key].position}</span>
              </>
            ) : (
              desktop && desktopKeys(layout, key)
            )}
          </li>
        ),
      )}
    </ul>
  );
}

interface HelpProps {
  device: DeviceClass;
  onBack: () => void;
}

interface ControlsProps extends HelpProps {
  vibration?: FuryAudio['vibration'];
  /** Only a new run waits here. Help from the title or pause menu goes straight back. */
  onPlay?: () => void;
  /** The endless level a new run would eventually replace. */
  replaces?: number;
}

interface PosterProps extends ControlsProps {
  title: 'Controls' | 'Madness' | 'Gear';
  children: ReactNode;
  power?: boolean;
  style?: CSSProperties;
}

const KEYS = { mobile: null, desktop: { play: 'Enter Space', back: 'Escape' } };

const desktopHint = (
  <small aria-hidden="true">
    <span className="fury-key-only">Enter / Space</span>
    <span className="fury-pad-only">Bottom face button</span>
  </small>
);

function PosterHeading({ title }: Pick<PosterProps, 'title'>) {
  const picture = useContext(PaperPicture);
  const src = picture('/art/sprites/bone.webp');
  const bone = <img src={src} width={96} height={60} alt="" />;
  return (
    <h2>
      {bone}
      {title}
      {bone}
    </h2>
  );
}

function usePosterDialog(back: () => void) {
  const pad = usePadLegend();
  const dialog = useFuryDialog(back);
  useLayoutEffect(() => {
    const sheet = dialog.current;
    if (!pad || !sheet || sheet.querySelector('dialog[open]')) return;
    // Switching to a controller can hide the focused remapping button.
    if (!sheet.querySelector(':focus')?.getClientRects().length)
      sheet.querySelector<HTMLButtonElement>('.fury-play')?.focus();
  }, [dialog, pad]);
  return dialog;
}

function posterActions(
  title: PosterProps['title'],
  device: DeviceClass,
  power: boolean,
  vibration: PosterProps['vibration'],
  action: ReactNode,
) {
  if (title === 'Gear') return null;
  if (title !== 'Controls') return action;
  if (device === 'desktop')
    return (
      <div className="fury-key-actions">
        {action}
        <KeyboardSettings power={power} />
      </div>
    );
  if (!vibration) return action;
  return (
    <div className="fury-phone-actions">
      {action}
      <VibrationButton device={vibration} />
    </div>
  );
}

/** Native modal focus and Escape keep the title or paused run underneath out of the way. */
function Poster({
  title,
  vibration,
  power = false,
  style,
  device,
  onBack,
  onPlay,
  replaces,
  children,
}: PosterProps) {
  const keys = KEYS[device];
  const dialog = usePosterDialog(onBack);
  const heading = <PosterHeading title={title} />;
  const action = (
    <MenuButton
      className="fury-button fury-play"
      onClick={onPlay ?? onBack}
      aria-describedby={replaces !== undefined ? 'fury-replace' : undefined}
      aria-keyshortcuts={keys?.play}
    >
      {onPlay ? 'Play' : 'Back'}
      {title !== 'Gear' && keys && desktopHint}
    </MenuButton>
  );
  return (
    <dialog
      className="fury-controls"
      data-poster={title}
      style={style}
      aria-label={title}
      ref={dialog}
      onCancel={onBack}
    >
      <div className="fury-poster">
        {title === 'Gear' ? (
          <header>
            {heading}
            {action}
          </header>
        ) : (
          heading
        )}
        {children}
        {replaces !== undefined && (
          <p id="fury-replace" className="fury-replace">
            Your first clear or death replaces the level {replaces} save.
          </p>
        )}
        {posterActions(title, device, power, vibration, action)}
        {onPlay && (
          <MenuButton
            className="fury-back"
            onClick={onBack}
            aria-label="Back"
            aria-keyshortcuts={keys?.back}
          >
            ×
          </MenuButton>
        )}
      </div>
    </dialog>
  );
}

/** The pad legend before a fresh run, or on demand from the title and Pause. */
export function FuryControls(props: ControlsProps & { stop: number }) {
  const picture = useContext(PaperPicture);
  const desktop = props.device === 'desktop';
  const power = powerAvailable(props.stop);
  const cost = specialCost(props.stop);
  const price: CSSProperties & { '--tooth-kicks': number } = {
    '--tooth-kicks': cost / SPECIAL_TEETH,
  };
  const method = useMethod(desktop, power);
  return (
    <Poster title="Controls" power={power} style={price} {...props}>
      <p className="fury-method">{method}</p>
      <MoveLegend desktop={desktop} power={power} />
      <p className="fury-charge-tip">
        <span className="fury-grin" aria-hidden="true">
          {Array.from({ length: SPECIAL_TEETH }, (_, tooth) => (
            <img
              key={tooth}
              src={picture('/art/carnage/tooth.webp')}
              alt=""
              width={103}
              height={128}
            />
          ))}
        </span>
        <span>
          Land <b>{cost} kicks</b>. Press <b>SPECIAL</b> when gold.
          <br />
          Full <b className="fury-auto">AUTO</b>? Kick toward an enemy to fire.
          {!props.onPlay && (
            <>
              <br />
              PERFECT hits &amp; combos fill <b className="fury-rage">RAGE</b>.
              Then RAMPAGE!
            </>
          )}
        </span>
      </p>
    </Poster>
  );
}

/** Explain what the one-line gags on arrival mean for a kick. */
const EFFECT: Record<MutatorId, string> = {
  giants: 'One extra hit. PERFECT skips it.',
  tiny: 'Little shits run 20% faster.',
  twins: 'Kick twice, half a beat apart.',
  ghosts: 'Ghosts follow 4½ beats later.',
  dark: 'Faded grunts reappear up close.',
  hasty: 'The band plays 10% faster.',
  moon: 'The dead float. The living run.',
  plague: 'The rain only hits the crowd.',
  volatile: 'Kick one dead. Neighbors fry.',
};

/** Only the rules affecting this stop, even after restarting or resuming a late lap. */
export function FuryMadness({
  device,
  onBack,
  state,
}: HelpProps & { state: FuryState }) {
  const venue = venueAt(state.route, state.stop);
  return (
    <Poster title="Madness" device={device} onBack={onBack}>
      <p className="fury-venue">
        Level {state.stop + 1} • {venue.title}
      </p>
      <ol className="fury-hazards" aria-label="In play">
        {state.muts.map((id) => (
          <li key={id}>
            <h3>{mutatorDef(id).name}</h3>
            <p>{EFFECT[id]}</p>
          </li>
        ))}
      </ol>
    </Poster>
  );
}

interface GearProps extends HelpProps {
  state: FuryState;
  items: readonly PerkId[];
}

/** One line per distinct prize, with the machine level earned across repeat picks. */
export function FuryGear({ state, device, items, onBack }: GearProps) {
  const late = overtime(state.route, state.stop);
  return (
    <Poster title="Gear" device={device} onBack={onBack}>
      {state.gadgets.some((gadget) => gadget.id !== 'honk') && (
        <p className="fury-crew-turns">
          Crew takes turns. At least {CREW_INTERVAL}s between attacks. Clean
          kicks aim them.
        </p>
      )}
      <ul className="fury-inventory" aria-label="This run">
        {items.map((id) => {
          const perk = perkDef(id);
          const gadget = state.gadgets.find((machine) => machine.id === id);
          return (
            <li key={id}>
              <PrizePicture
                perk={id}
                level={gadget?.level ?? 1}
                loading="lazy"
              />
              <div>
                <h3>{perkName(id, gadget?.level ?? 1)}</h3>
                {gadget && (
                  <b>
                    {gadget.level === GADGET_LEVELS ? 'Maxed' : 'Crew'} • Level{' '}
                    {gadget.level} of {GADGET_LEVELS}
                  </b>
                )}
                <p>
                  {retiredPerk(id, late) ? 'Off duty in overtime.' : perk.blurb}
                </p>
                {gadget && (
                  <small>{gadgetPeriod(gadget)} beats to recharge</small>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Poster>
  );
}
