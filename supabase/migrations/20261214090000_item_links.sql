-- An optional link at the end of a library point (an achievement's case study,
-- a demo), shown on resumes as its label ("Case study", "Demo"; "Link" when blank).
alter table public.library_items
  add column link text check (link is null or (length(btrim(link)) > 0 and length(link) <= 500)),
  add column link_label text check (link_label is null or (length(btrim(link_label)) > 0 and length(link_label) <= 30));
