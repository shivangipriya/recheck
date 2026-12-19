# Recheck

An agent that works a third-party renewal queue: it checks every value in a
vendor's new submission against the documents attached to it, decides what can
clear, what needs a document, and what only a person can sign off. Nothing is
approved on the strength of the paperwork alone.

**Live:** https://shivangipriya.github.io/recheck/

**The packets are synthetic.** Every vendor, person, licence number, policy and
document in this build was written for the demo. No real organisation appears in
it, and nothing in it is a claim about a real vendor.

## The problem it is aimed at

A regulated organisation with a few hundred third parties reassesses each one
every year. The work arrives as a packet: the record approved last time, the
vendor's new submission, and a bundle of PDFs. Someone has to read the bundle,
compare it with the record, notice that the insurance figure in the submission is
not the one on the certificate, and decide whether the vendor can stay.

Done properly it takes one to three hours a packet. Done at the end of a quarter,
with forty packets on the desk, it becomes a signature. Vendor risk teams know
this. The audit finding that follows is usually not fraud, it is a review that
was never really a review.

## What it does

For each packet it:

- **diffs** the new submission against the record you approved last time, with
  date, entity-name and identifier normalisation, so `31/03/2027` and `2027-03-31`
  are the same date and `Pvt Ltd` and `Private Limited` are the same entity;
- **searches every attached document** for each submitted value and returns the
  document, the line and the verbatim span. A value is backed only if the text is
  actually there;
- **turns what it cannot support into a reason code** instead of an approval: a
  changed value with no span is a document request, a submission that contradicts
  an attached document is a hold;
- **holds the things paperwork cannot close**: a bank change needs a bank-issued
  letter and a callback to the number already on file, an ownership change needs
  fresh screening, a new data category or processor needs a privacy decision;
- **checks freshness**: cover expiring inside the horizon, certificates already
  expired, screening older than the policy window, and identifiers already used by
  another vendor in the queue;
- **writes the vendor request** from the reason codes, and the callback note for
  whoever has to pick up the phone;
- **records your decision and the reason**, then reports how often each rule was
  overridden. A rule that is overridden on most packets is a rule with a problem,
  and the app says so;
- **gates model output**: extraction can be done by a language model, but nothing
  a model returns is accepted unless it carries a quote that appears verbatim in
  the attached documents.

Auto-clear is the only decision that needs no human, and it is only reached when
there are no holds and no missing evidence.

## Why this is an agent and not a form

A form collects answers. This is a loop over many documents with a decision at the
end of it: plan the queue, read the record, read the submission, search the
documents, apply the rules, take the highest severity, write the ask, report what
could not be settled. A dashboard can show you the queue; it cannot work it.

## Using it

Open the page. Press **Run the queue** to work all six packets, then open a packet
to see what changed, what each document says, and the exact quote behind every
verdict. Record your own decision at the bottom of a packet; the Ledger tab keeps
the record and the override rates.

Links are shareable: `#packet/P-1042` opens one packet, `#ledger` the decisions.

## Tested

61 checks run in the Checks tab and in node (`node -e "..."` or any runner that
loads `data.js`, `engine.js` and `tests.js`). They cover the six packets, the
diff, evidence matching, contradictions, every rule, decision precedence, the
vendor draft, the override accounting, date and entity normalisation, and the
model-output gate, including the negative cases that must stay quiet.

## Limits, honestly

- Documents are read as labelled text. A scanned certificate needs OCR before this
  can read it, and this build does not do OCR.
- Labels are matched against an English list. A document written in another
  language needs its labels added first.
- The rules are a starting policy, not a regulatory opinion. Thresholds and
  required fields are meant to be edited by the team that owns the risk.
- Everything runs in the page: no account, no server, no model call. That is why
  the packets here can be opened by anyone without a data-protection question, and
  also why there is no shared state between two people yet.

---

Maintained by [Shivangi Priya](https://www.linkedin.com/in/shivangii-priyaa).
