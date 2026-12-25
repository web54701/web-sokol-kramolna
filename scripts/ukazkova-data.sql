-- Ukázková data pro předvedení. JEN pro zkušební databázi, nikdy pro ostrou:
--   npx wrangler d1 execute sokol-kramolna-db-staging --env preview --remote --file=scripts/ukazkova-data.sql
-- Jména jsou vymyšlená, e-mail je prázdný, aby se nikomu nic neodeslalo. Termíny se počítají od pondělí
-- tohoto týdne; skript lze spustit znovu, smaže přitom jen dřívější ukázku (poznámka „Ukázka“).

DELETE FROM reservations WHERE note = 'Ukázka';
DELETE FROM blocked_slots WHERE note LIKE 'Ukázka:%';

INSERT INTO reservations (activity, date, hours, spots, name, email, phone, note, payment, price, created_at, confirmed_at)
SELECT column1, date('now', '-6 days', 'weekday 1', '+' || column2 || ' days'), column3, column4, column5, '',
       '000 000 0' || column6, 'Ukázka', column7, column8,
       strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM (VALUES
  ('tenis',  8, '[17,18]',    1, 'Jan Ukázkový',      '01', 'hotove',  200),
  ('tenis', 10, '[16]',       1, 'Eva Příkladová',    '02', 'prevod',  100),
  ('tenis', 12, '[10,11]',    1, 'Rodina Vzorových',  '03', 'hotove',  200),
  ('tenis', 15, '[17,18]',    1, 'Jan Ukázkový',      '01', 'hotove',  200),
  ('tenis', 18, '[15,16,17]', 1, 'Petr Zkušební',     '04', 'prevod',  300),
  ('tenis', 20, '[9,10]',     1, 'Eva Příkladová',    '02', 'hotove',  200),
  ('tenis', 22, '[17,18]',    1, 'Jan Ukázkový',      '01', 'hotove',  200),
  ('tenis', 26, '[13,14]',    1, 'Rodina Vzorových',  '03', 'hotove',  200),
  ('gym',    7, '[18]',       2, 'Tomáš Modelový',    '05', 'hotove',  200),
  ('gym',    9, '[18,19]',    1, 'Lucie Smyšlená',    '06', 'prevod',  200),
  ('gym',    9, '[18]',       4, 'Kroužek Ukázka',    '07', 'prevod',  400),
  ('gym',   11, '[7]',        1, 'Tomáš Modelový',    '05', 'hotove',  100),
  ('gym',   14, '[18]',       2, 'Tomáš Modelový',    '05', 'hotove',  200),
  ('gym',   16, '[17,18]',   15, 'Turnaj Ukázka',     '08', 'prevod', 3000),
  ('gym',   21, '[18]',       2, 'Tomáš Modelový',    '05', 'hotove',  200),
  ('gym',   23, '[18,19]',    1, 'Lucie Smyšlená',    '06', 'prevod',  200)
);

INSERT INTO blocked_slots (activity, type, dow, date, hours, note, note_public, created_at)
VALUES ('tenis', 'recurring', 3, NULL, '[8,9]', 'Ukázka: údržba kurtu', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

-- Tenis dočasně celoročně, aby šlo předvádět i v zimě. Zpět na 1. 4. – 31. 10.: viz docs/scenar-predvedeni.md.
UPDATE settings SET season_from = NULL, season_to = NULL WHERE activity = 'tenis';
