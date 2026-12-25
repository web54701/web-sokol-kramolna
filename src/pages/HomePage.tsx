import { lazy, Suspense, useState, type CSSProperties } from 'react';
import { Icon } from '../components/Icon';
import { IconByName } from '../components/IconByName';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import { OpeningHours, OPENING_HINT } from '../components/OpeningHours';
import { useZoneAll, useSingletonObject, useGlobalContact, visibilityClass, type ZoneObject } from '../content/hooks';
import { useEdit } from '../content/edit-context';
import { EditableText, EditableImage, EditableIcon, EditableNote, HideToggle, CardOverlay, AddCardSlot } from '../content/editable';
import { HERO_IMAGE_SPEC } from '../content/image-specs';
import type { HeroData, ActionCardData, InfoColData, TextSize } from '../content/types';
import type { Route } from '../types';

// Modál karty se načítá líně — do veřejného balíčku se tak nedostane admin kód.
const CardEditModal = lazy(() =>
  import('../admin/CardEditModal').then((m) => ({ default: m.CardEditModal })));

type Props = {
  onNavigate: (route: Route) => void;
  isAdmin?: boolean;
  onAdminActivate?: () => void;
};

/** CSS třída velikosti písma (md = výchozí, bez třídy). */
function sizeClass(size?: TextSize): string | undefined {
  return size && size !== 'md' ? `sk-size-${size}` : undefined;
}

export function HomePage({ onNavigate, isAdmin, onAdminActivate }: Props) {
  const edit = useEdit();
  const hero = useSingletonObject<HeroData>('home.hero');
  const allCards = useZoneAll<ActionCardData>('home.cards');
  const infoCols = useZoneAll<InfoColData>('home.info');
  const [creating, setCreating] = useState(false);

  // V editaci ukazujeme i skryté objekty (ztlumeně); na webu jen viditelné.
  const cards = edit.enabled ? allCards : allCards.filter((c) => !c.hidden);
  const visibleInfo = edit.enabled ? infoCols : infoCols.filter((c) => !c.hidden);

  const saveHero = (data: HeroData) => { if (hero) void edit.patchData(hero.id, data); };

  return (
    <div className="sk-page skp-home">
      <Header active={null} onNavigate={onNavigate} isAdmin={isAdmin} onAdminActivate={onAdminActivate} />

      <div className="skp-home-scroll">
        {hero && (
          <div className="skp-home-hero">
            <EditableImage
              spec={HERO_IMAGE_SPEC}
              current={hero.data.img}
              onPick={(url) => saveHero({ ...hero.data, img: url })}
            >
              <img src={hero.data.img} alt={hero.data.imgAlt} />
            </EditableImage>
            <div className="skp-home-hero-scrim" />
            <div className="skp-home-hero-text">
              <EditableText
                as="h1"
                className={sizeClass(hero.data.titleSize)}
                value={hero.data.title}
                size={hero.data.titleSize}
                onSize={(s) => saveHero({ ...hero.data, titleSize: s })}
                onSave={(t) => saveHero({ ...hero.data, title: t })}
              />
              <EditableText
                as="p"
                multiline
                className={sizeClass(hero.data.subtitleSize)}
                value={hero.data.subtitle}
                size={hero.data.subtitleSize}
                onSize={(s) => saveHero({ ...hero.data, subtitleSize: s })}
                onSave={(t) => saveHero({ ...hero.data, subtitle: t })}
              />
            </div>
          </div>
        )}

        <div className="skp-home-cards">
          {cards.map((c) => <ActionCard key={c.id} card={c} onNavigate={onNavigate} />)}
          <AddCardSlot onClick={() => setCreating(true)} />
        </div>

        <section
          className="sk-info-row skp-info-row"
          style={{ '--info-cols': visibleInfo.length } as CSSProperties}
        >
          {visibleInfo.map((col) => <InfoCol key={col.id} col={col} />)}
        </section>

        <Footer />
      </div>

      {creating && (
        <Suspense fallback={null}>
          <CardEditModal
            onSave={(data) => { void edit.createInZone('home.cards', 'action_card', data); setCreating(false); }}
            onClose={() => setCreating(false)}
          />
        </Suspense>
      )}
    </div>
  );
}

function ActionCard({ card, onNavigate }: { card: ZoneObject<ActionCardData>; onNavigate: (route: Route) => void }) {
  const edit = useEdit();
  const [editingCard, setEditingCard] = useState(false);
  const c = card.data;
  const save = (data: ActionCardData) => { void edit.patchData(card.id, data); };

  return (
    <div
      className={`sk-action-card is-${c.tone}` + visibilityClass(card.visibility) + (card.hidden ? ' sk-ed-hidden' : '')}
      onClick={edit.enabled ? undefined : () => onNavigate(c.route as Route)}
    >
      <CardOverlay
        hidden={card.hidden}
        onEdit={() => setEditingCard(true)}
        onToggleHidden={() => void edit.setHidden(card.id, !card.hidden)}
        onDelete={() => { if (window.confirm('Opravdu smazat tuto kartu?')) void edit.remove(card.id); }}
      />
      <div className="sk-action-icon"><img src={c.img} alt="" /></div>
      <div className="sk-action-body">
        <EditableText as="div" className="sk-action-title" value={c.title} onSave={(t) => save({ ...c, title: t })} />
        <EditableText as="div" className="sk-action-sub" multiline value={c.sub} onSave={(t) => save({ ...c, sub: t })} />
        <div className="sk-action-cta">
          <EditableText as="span" value={c.cta} onSave={(t) => save({ ...c, cta: t })} />
          <Icon.arrowR size={20} />
        </div>
      </div>
      {editingCard && (
        <Suspense fallback={null}>
          <CardEditModal
            initial={c}
            onSave={(data) => { save(data); setEditingCard(false); }}
            onClose={() => setEditingCard(false)}
          />
        </Suspense>
      )}
    </div>
  );
}

/** Poznámka v editaci: data sloupce se spravují v globálním nastavení. */
function SettingsNote({ kind }: { kind: string }) {
  const { enabled } = useEdit();
  if (!enabled) return null;
  return (
    <div className="sk-ed-note">
      <Icon.gear size={12} /> {kind === 'hours' ? OPENING_HINT : `${SETTINGS_LABEL[kind]} se přebírá z nastavení → Kontaktní údaje.`}
    </div>
  );
}

function InfoCol({ col }: { col: ZoneObject<InfoColData> }) {
  const edit = useEdit();
  const contact = useGlobalContact();
  const { icon, title, kind, body } = col.data;
  const save = (data: InfoColData) => { void edit.patchData(col.id, data); };

  return (
    <div className={'sk-info-col' + visibilityClass(col.visibility) + (col.hidden ? ' sk-ed-hidden' : '')}>
      <HideToggle hidden={col.hidden} onToggle={() => void edit.setHidden(col.id, !col.hidden)} />

      {kind === 'text' ? (
        <h4>
          <span className="sk-info-icon"><EditableIcon name={icon} onPick={(n) => save({ ...col.data, icon: n })} /></span>
          <EditableText as="span" value={title} onSave={(t) => save({ ...col.data, title: t })} />
        </h4>
      ) : (
        <h4><span className="sk-info-icon"><IconByName name={icon} /></span> {title}</h4>
      )}

      {kind === 'address' && (
        <p>{contact.addressLines.map((line, i) => <span key={i}>{line}{i < contact.addressLines.length - 1 && <br />}</span>)}</p>
      )}
      {kind === 'contact' && (
        <p>{contact.phone}<br />{contact.email}</p>
      )}
      {kind === 'hours' && (
        <>
          <h5>Tenis</h5>
          <OpeningHours mode="tenis" short />
          <h5>Posilovna</h5>
          <OpeningHours mode="gym" short />
        </>
      )}

      {/* Volitelný uživatelský text na konci sloupce — v libovolné kategorii lze přidat/odebrat/upravit.
          U adresy/kontaktu (obsah je odstavec) přidáme horní mezeru jako u otevírací doby. */}
      <EditableNote
        value={body}
        onSave={(t) => save({ ...col.data, body: t })}
        spaced={kind === 'address' || kind === 'contact'}
      />

      {/* Hint o zdroji dat (pouze editace, pouze datové kategorie) — přišpendlený ke dnu. */}
      {kind !== 'text' && <SettingsNote kind={kind} />}
    </div>
  );
}

const SETTINGS_LABEL: Record<string, string> = {
  address: 'Adresa',
  contact: 'Telefon a e-mail',
};
