/**
 * ShopPage.jsx — Cosmetics shop backed by the server catalogue.
 *
 * Ownership, prices and equipping are enforced by the API; this page only
 * renders the returned catalogue and the account wallet. Board and piece
 * cosmetics are applied globally through `data-board` / `data-pieces` on
 * <html>, so the play, academy, tactics and analysis boards all restyle.
 */

import { useState } from 'react';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Btn, LinkButton } from '../../shared/ui/buttons.jsx';
import { Panel, StatCard } from '../../shared/ui/cards.jsx';
import { Banner, LoadingState, Tag } from '../../shared/ui/feedback.jsx';
import { PageHeader, Stack, StatGrid } from '../../shared/ui/layout.jsx';

const GROUPS = [
  { kind: 'board', titleKey: 'shop.boards', subKey: 'shop.boardsSub' },
  { kind: 'pieces', titleKey: 'shop.pieces', subKey: 'shop.piecesSub' },
  { kind: 'avatar', titleKey: 'shop.avatars', subKey: 'shop.avatarsSub' },
];

const SLOT = { board: 'board', pieces: 'pieces', avatar: 'avatar' };

export default function ShopPage() {
  const { t } = useI18n();
  const { status, account, loadout, items, inventory, purchase, equip } = useAuth();
  const { toast } = useFeedback();
  const [pending, setPending] = useState(null);

  if (status === 'loading') {
    return (
      <Stack>
        <PageHeader title={t('shop.title')} subtitle={t('shop.subtitle')} />
        <LoadingState label={t('shop.loading')} />
      </Stack>
    );
  }

  if (status !== 'authed') {
    return (
      <Stack>
        <PageHeader title={t('shop.title')} subtitle={t('shop.subtitle')} />
        <Banner tone="info" title={t('shop.guestTitle')}>
          {t('shop.guestText')}
        </Banner>
        <div>
          <LinkButton to="/login">{t('auth.signIn')}</LinkButton>
        </div>
      </Stack>
    );
  }

  const buy = async item => {
    setPending(item.id);
    try {
      await purchase(item.id);
      await equip(item.id);
      toast(t('shop.purchased', { item: t(`shop.items.${item.id}.name`) }), 'success');
    } catch (err) {
      toast(t('shop.error', { message: err.message }), 'error');
    } finally {
      setPending(null);
    }
  };

  const wear = async item => {
    setPending(item.id);
    try {
      await equip(item.id);
      toast(t('shop.equippedToast', { item: t(`shop.items.${item.id}.name`) }), 'success');
    } catch (err) {
      toast(t('shop.error', { message: err.message }), 'error');
    } finally {
      setPending(null);
    }
  };

  return (
    <Stack>
      <PageHeader title={t('shop.title')} subtitle={t('shop.subtitle')} />

      <StatGrid>
        <StatCard label={t('shop.coins')} value={`🪙 ${account.coins}`} sub={t('shop.coinsSub')} />
        <StatCard
          label={t('shop.owned')}
          value={`${inventory.length}/${items.length}`}
          sub={t('shop.ownedSub', { total: items.length })}
        />
        <StatCard label={t('shop.reputation')} value={account.reputation} sub={t('shop.reputationSub')} />
        <StatCard label={t('shop.rating')} value={account.rating} sub={t('shop.ratingSub')} />
      </StatGrid>

      {GROUPS.map(group => {
        const groupItems = items.filter(item => item.kind === group.kind);
        return (
          <Panel key={group.kind} title={t(group.titleKey)} subtitle={t(group.subKey)}>
            <div className="grid gap-3 sm:grid-cols-2">
              {groupItems.map(item => {
                const owned = inventory.includes(item.id);
                const equipped = loadout?.[SLOT[item.kind]] === item.id;
                const affordable = account.coins >= item.price;
                return (
                  <div key={item.id} className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3">
                    <ItemPreview item={item} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{t(`shop.items.${item.id}.name`)}</p>
                      <p className="text-xs leading-snug text-muted">{t(`shop.items.${item.id}.description`)}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {equipped ? <Tag tone="success">{t('shop.equipped')}</Tag> : null}
                        {owned && !equipped ? <Tag tone="muted">{t('shop.ownedTag')}</Tag> : null}
                        {!owned ? <Tag tone="xp">🪙 {item.price}</Tag> : null}
                      </div>
                    </div>
                    <div className="shrink-0">
                      {owned ? (
                        equipped ? (
                          <Btn size="sm" variant="secondary" disabled>{t('shop.equipped')}</Btn>
                        ) : (
                          <Btn size="sm" disabled={pending === item.id} onClick={() => wear(item)}>
                            {t('shop.equip')}
                          </Btn>
                        )
                      ) : (
                        <Btn
                          size="sm"
                          variant="secondary"
                          disabled={!affordable || pending === item.id}
                          onClick={() => buy(item)}
                        >
                          {affordable ? t('shop.buy', { price: item.price }) : t('shop.notEnough')}
                        </Btn>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>
        );
      })}

      <p className="px-1 text-xs text-muted">{t('shop.honestNote')}</p>
    </Stack>
  );
}

function ItemPreview({ item }) {
  if (item.kind === 'avatar') {
    return (
      <div className="grid h-16 w-16 shrink-0 place-items-center rounded-xl border border-border bg-surface-secondary text-3xl" aria-hidden="true">
        {item.emoji}
      </div>
    );
  }

  if (item.kind === 'pieces') {
    return (
      <div className="grid h-16 w-16 shrink-0 place-items-center rounded-xl border border-border" style={{ background: '#242a33' }} aria-hidden="true">
        <span
          className="text-3xl leading-none"
          style={{ color: item.preview[0], WebkitTextStroke: `1.2px ${item.preview[1]}` }}
        >
          ♞
        </span>
      </div>
    );
  }

  const [light, dark] = item.preview;
  return (
    <div className="grid h-16 w-16 shrink-0 grid-cols-2 overflow-hidden rounded-xl border border-border" aria-hidden="true">
      {[light, dark, dark, light].map((color, index) => (
        <span key={index} style={{ background: color }} />
      ))}
    </div>
  );
}
