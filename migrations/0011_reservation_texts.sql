-- Texty k lhůtě 60 minut, stránkám z e-mailu a zrušení správcem pro databázi, která už obsah má.
-- Mění jen původní znění; texty upravené v administraci zůstanou, jak jsou. Lze spustit opakovaně.

UPDATE content_objects
SET data = replace(data, 'POTVRDIT REZERVACI:', 'POTVRDIT REZERVACI (do 60 minut, potom se termín uvolní):'), updated_at = datetime('now')
WHERE zone = 'email.templates' AND json_extract(data, '$.key') = 'confirmation' AND instr(data, 'POTVRDIT REZERVACI:') > 0;

-- Poznámka odporovala otevírací době posilovny.
UPDATE content_objects
SET data = replace(data, 'Rezervovat online lze v provozních hodinách správce (8:00–20:00).', 'Online lze rezervovat v celé otevírací době.'), updated_at = datetime('now')
WHERE zone = 'gym.meta' AND instr(data, 'Rezervovat online lze v provozních hodinách správce (8:00–20:00).') > 0;

INSERT INTO content_objects (zone, type, sort, hidden, visibility, data, updated_at)
SELECT 'email.templates', 'email_template', (SELECT COALESCE(MAX(sort), -1) + 1 FROM content_objects WHERE zone = 'email.templates'), 0, 'all', '{"key":"cancelled","subject":"Rezervace zrušena – TJ Sokol Kramolna","body":"Dobrý den, {name},\n\nVaši rezervaci jsme museli zrušit.\n\nAktivita: {activity}\nDatum:    {date}\nHodiny:   {hours}\n\nPokud chcete vědět víc nebo si domluvit jiný termín, ozvěte se nám. Kontakty najdete na webu.\n\nS pozdravem,\nTJ Sokol Kramolna"}', datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM content_objects WHERE zone = 'email.templates' AND json_extract(data, '$.key') = 'cancelled');

INSERT INTO content_objects (zone, type, sort, hidden, visibility, data, updated_at)
SELECT 'resv.texts', 'ui_text', (SELECT COALESCE(MAX(sort), -1) + 1 FROM content_objects WHERE zone = 'resv.texts'), 0, 'all', '{"key":"hold_notice","text":"Rezervaci potvrďte odkazem v e-mailu do 60 minut, potom se termín uvolní."}', datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM content_objects WHERE zone = 'resv.texts' AND json_extract(data, '$.key') = 'hold_notice');

INSERT INTO content_objects (zone, type, sort, hidden, visibility, data, updated_at)
SELECT 'resv.texts', 'ui_text', (SELECT COALESCE(MAX(sort), -1) + 1 FROM content_objects WHERE zone = 'resv.texts'), 0, 'all', '{"key":"email_confirm_ask","text":"Zkontrolujte údaje a rezervaci potvrďte tlačítkem."}', datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM content_objects WHERE zone = 'resv.texts' AND json_extract(data, '$.key') = 'email_confirm_ask');

INSERT INTO content_objects (zone, type, sort, hidden, visibility, data, updated_at)
SELECT 'resv.texts', 'ui_text', (SELECT COALESCE(MAX(sort), -1) + 1 FROM content_objects WHERE zone = 'resv.texts'), 0, 'all', '{"key":"email_confirm_expired","text":"Lhůta 60 minut na potvrzení vypršela a termín se uvolnil. Založte prosím rezervaci znovu."}', datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM content_objects WHERE zone = 'resv.texts' AND json_extract(data, '$.key') = 'email_confirm_expired');

INSERT INTO content_objects (zone, type, sort, hidden, visibility, data, updated_at)
SELECT 'resv.texts', 'ui_text', (SELECT COALESCE(MAX(sort), -1) + 1 FROM content_objects WHERE zone = 'resv.texts'), 0, 'all', '{"key":"email_cancel_ask","text":"Opravdu chcete tuto rezervaci zrušit? Zrušení nejde vrátit."}', datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM content_objects WHERE zone = 'resv.texts' AND json_extract(data, '$.key') = 'email_cancel_ask');
