-- The legacy stage id is renamed to "qualifiziert": lead rows and the logged stage changes.
UPDATE `leads` SET `stage` = 'qualifiziert' WHERE `stage` = 'goldstandard';
--> statement-breakpoint
UPDATE `activities` SET `meta` = replace(`meta`, '"goldstandard"', '"qualifiziert"') WHERE `type` = 'stage_change' AND `meta` LIKE '%"goldstandard"%';
