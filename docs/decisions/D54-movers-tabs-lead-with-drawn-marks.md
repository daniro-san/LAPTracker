## D54 — Movers tabs lead with drawn marks (2026-11-06, owner, 08zzf, issue #70)

Amends DESIGN.md's language-light rule "no icons that need a culture to read (no skull for kills)" for one place. With the Rank tab the Movers card has four tabs, and at 360 px the game's words wrapped to a second line in ru and de. The owner asked for icons instead.

- **Marks.** A boxing glove for Might, a skull for Kills, a trophy for Rank: the brand's 16 px filled cut (`icon_might`, `icon_kills`, `icon_rank` in `docs/brand/drawing/examples/ornaments.py`; `lib/brand/components/MoverMarks.tsx`). A flexed arm was tried first and read as a sock at 16 px.
- **The word stays.** Below 640 px a tab shows its mark and arrow, with the word as screen-reader text; the open tab's `WORD ▲` heads its panel, so the word is one tap away. From 640 px the word shows beside the mark. Section headings, legend and every other label keep the game's word.
- **Only here.** Every other place still follows the no-culture-icon rule.

**Amendment 2026-12-02 (issue #900, public-pages UX panel #775; branch feat/900-who-fought).** Below 640 px each tab now shows its word too, on its own line under the mark and arrow; from 640 px the word stays beside them. The panel found the marks alone at 360 px slow to read. The words still don't fit beside the marks in four 360 px tabs, but they fit on a line of their own: checked at 360 px in en, de, id, ru, sv and vi, the longest being `PLACERING`, `УБИЙСТВА` and `LỰC CHIẾN`, with none wrapping. The panel's `WORD ▲` line under the tabs on a phone is gone, because the open tab now names itself. On a KvK (`kvkOf`), the card opens on Kills ▲ when that tab has a row (`firstTab`'s `lead`), and otherwise on the first tab with a row.
