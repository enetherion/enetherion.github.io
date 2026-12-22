-- Mesaj tepkisi: hazır 10 emoji yerine her emoji (yazı, rakam ve noktalama kabul edilmez)
alter table public.dm_reactions drop constraint if exists dm_reactions_emoji_check;
alter table public.dm_reactions add constraint dm_reactions_emoji_check check (
  char_length(emoji) between 1 and 14
  and emoji ~ '^[\u00A9\u00AE\u200D\u203C\u2049\u20E3\u2122\u2139\u2190-\u2BFF\u3030\u303D\u3297\u3299\uFE0F\U0001F000-\U0001FAFF\U000E0020-\U000E007F]+$'
  and emoji !~ '^[\u200D\uFE0F\u20E3\U000E0020-\U000E007F]+$'
);
