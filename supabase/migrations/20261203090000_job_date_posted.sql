-- When the employer first posted the job. Filled from the posting
-- when a job comes from the Job Inbox; optional when added by hand.
alter table public.jobs add column date_posted date;
