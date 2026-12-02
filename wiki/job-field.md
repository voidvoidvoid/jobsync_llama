---
type: how-to
title: Job Field
description: Setting the field you are looking for, so an AI check of job titles drops postings from other professions in search automations and in My Jobs.
feature: automations
tags: [job field, title check, relevance, filter, delete jobs, off-field, it jobs, search automations, my jobs, ai]
aliases: [title filter, field filter, irrelevant jobs, dequalify, disqualify by title, quick filter, clean up jobs]
status: stable
stale_after: 2027-12-31
---

# Job Field

## What does the job title check do?

Broad searches pull in postings from every profession: a search for remote work can return dermatologists, litigation attorneys and economists alongside the IT jobs you want. The job title check asks your AI provider, from the title alone, whether each job is in the field you are looking for, and drops the ones that clearly are not. It reads no descriptions, so it is quick even with a local model, and many titles go in one request.

The AI judges what the job mainly does, not the buzzwords in its title. AI trainer, rater and evaluation gigs ("Economics Specialist – AI Trainer", "Dermatology MD - AI Evaluation Specialist") are judged by the expertise they hire for, so they count as economics or medicine even when your field mentions AI; a coding AI trainer still fits an IT field. Engineering in another discipline, such as electrical or civil, is not IT. If the AI cannot be reached or its reply cannot be read, every title is kept. Verdicts are remembered until JobSync restarts, so a board that keeps listing the same jobs is not asked about them again.

## How do I set my field?

Open **Settings → Job Field** and describe the work you want, for example "IT: software development, DevOps, cloud and infrastructure, data engineering, IT support, cybersecurity". Naming a few kinds of roles helps the AI judge edge cases. Leave it empty to turn the check off.

**Strict** (on by default) keeps only titles that clearly fit your field, so generic titles that name no field, such as "Operations Manager" or "Specialist", are dropped too; "IT Operations Manager" is kept. Turn it off to drop only titles clearly in another profession and keep the generic ones.

## What happens in search automations?

With **Check titles in search automations** on (the default), each run checks the titles of the new jobs that passed the keyword and relevance filters, before any is saved or analyzed. Jobs outside your field are skipped: they are not saved and cost no match analysis. The run log names some of them, and the run's funnel gains an **In your field** step.

Skipped jobs are not stored, so a later run may fetch them again; they are dropped again by title. See [Remote Job Search](./remote-job-search.md) for the other filters a run applies.

## How do I clean up jobs I already have?

On **My Jobs**, click **Check titles** in the toolbar. Every job still in **New** is checked, and the ones outside your field are listed, all ticked. Untick any you want to keep, then click **Delete**. Only jobs still in New are deleted; a job you have moved on, such as Applied or Interview, is never checked or deleted.
