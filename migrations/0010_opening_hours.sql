-- Sezóna a otevírací doba sportovišť. Jediné místo, kterým se řídí kalendář i server;
-- upravuje se ve Správě rezervací → Nastavení. Hodnoty odpovídají dosavadním textům na webu.
-- Sezóna je „MM-DD“ včetně obou dnů, NULL = celoročně. Hodiny jsou celé, „do“ je čas zavření.

ALTER TABLE settings ADD COLUMN season_from TEXT;
ALTER TABLE settings ADD COLUMN season_to TEXT;
ALTER TABLE settings ADD COLUMN weekday_from INTEGER;
ALTER TABLE settings ADD COLUMN weekday_to INTEGER;
ALTER TABLE settings ADD COLUMN weekend_from INTEGER;
ALTER TABLE settings ADD COLUMN weekend_to INTEGER;

INSERT OR IGNORE INTO settings (activity, email_verification) VALUES ('tenis', 1), ('gym', 1);

UPDATE settings SET season_from = '04-01', season_to = '10-31',
  weekday_from = 8, weekday_to = 21, weekend_from = 9, weekend_to = 20 WHERE activity = 'tenis';
UPDATE settings SET weekday_from = 6, weekday_to = 22, weekend_from = 8, weekend_to = 20 WHERE activity = 'gym';
