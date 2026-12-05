#!/usr/bin/env node
import fs from 'node:fs';
import {
  clearAuthConfig,
  getAuthStatus,
  saveAuthConfig,
} from './firestore-rest.mjs';
import {
  addBatchExam,
  addChain,
  addCountdown,
  addCustomSubject,
  adjustProblems,
  catchUpAll,
  createPrepSlicesForBatchExam,
  deleteBatchExam,
  deleteChain,
  deleteCountdown,
  deleteCustomSubject,
  deleteSlice,
  dominoShift,
  editBatchExam,
  editChain,
  editCountdown,
  editCustomSubject,
  editSlice,
  exportBackup,
  getFullState,
  getSummary,
  getSyllabus,
  listBatchExams,
  listChains,
  listCountdowns,
  listSlices,
  listSubjects,
  pinCountdown,
  pushSlicePlusOne,
  spawnEchoes,
  toggleSlice,
  updateBatchExamProgress,
} from './chronos-engine.mjs';

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const eqIdx = arg.indexOf('=');
      if (eqIdx !== -1) {
        const k = arg.slice(2, eqIdx);
        const v = arg.slice(eqIdx + 1);
        flags[k] = v;
      } else {
        const k = arg.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          flags[k] = next;
          i++;
        } else {
          flags[k] = true;
        }
      }
    } else if (arg === '-h') {
      flags.help = true;
    } else {
      positional.push(arg);
    }
  }
  return { command: positional[0] || 'help', args: positional.slice(1), flags };
}

function parseBoolFlag(val, fallback = undefined) {
  if (val === undefined) return fallback;
  if (val === true || val === 'true' || val === '1' || val === 'yes') return true;
  if (val === false || val === 'false' || val === '0' || val === 'no') return false;
  return fallback;
}

const HELP_TEXT = `Chronos HSC — Antigravity Local CLI (Firestore Sync Bridge)

Usage:
  node api/chronos-cli.mjs <command> [options] [--json]

Auth:
  auth --uid <uid> --email <email> --refresh-token <token>   Save & verify Firebase refresh token
  auth --status                                              Check current auth status
  auth --logout                                              Remove local saved credentials

Read & Overview:
  summary                                                    Today's slices, overdue count, XP, exams
  state                                                      Full raw Firestore state (use with --json)
  syllabus [--subject PHYSICS] [--paper FIRST_PAPER]         NCTB HSC Bangla syllabus catalog
  export-backup [--out backup.json]                          Export Android-compatible v2 backup JSON

Chapters / Chains:
  list-chains [--subject PHYSICS] [--completed true|false] [--search text]
  add-chain --subject PHYSICS [--paper FIRST_PAPER] --chapter 2 [--name "..."] [--days 5] [--start today|YYYY-MM-DD] [--problems 6] [--curve CONCEPT_TO_PROBLEM] [--energy HIGH_FOCUS]
            (or use --custom-subject "NameOrCode" instead of --subject)
  edit-chain <chainId> [--name "..."] [--chapter N] [--days N] [--start YYYY-MM-DD] [--problems N] [--curve ...] [--energy ...]
  delete-chain <chainId>
  spawn-echoes <chainId> [--confidence BRUTAL|MEDIUM|EASY]

Daily Slices:
  list-slices [--today | --overdue | --date YYYY-MM-DD] [--chain <chainId>] [--completed true|false]
  edit-slice <sliceId> [--title "..."] [--phase "..."] [--date YYYY-MM-DD] [--problems-target N] [--problems-completed N] [--completed true|false]
  toggle-slice <sliceId>
  problems <sliceId> [--delta +1|-1 | --set N]
  push-slice <sliceId>                                       Push slice + remaining chain +1 day
  delete-slice <sliceId>                                     Delete slice & reindex chain

Scheduler Actions:
  domino-shift                                               Cascade overdue chains cleanly from today
  catch-up-all                                               Pull all overdue slices to today

Subjects:
  list-subjects                                              List built-in HSC + custom subjects
  add-subject --name "Engineering Math" [--code EMATH] [--color "#00E5FF"] [--category HEAVY_ANALYTICAL] [--single-paper true|false]
  edit-subject <idOrName> [--name "..."] [--code "..."] [--color "#..."] [--single-paper true|false] [--recreate-chains true|false]
  delete-subject <idOrName>

Batch / Coaching Exams:
  list-batch-exams [--active-only]
  add-batch-exam --subject "Physics" [--paper "1st Paper"] --chapters "Ch 2, 3" --date YYYY-MM-DD [--batch "Udvash"] [--format MCQ_AND_CQ_BOTH|MCQ_ONLY|CQ_ONLY] [--mcq 25] [--cq 3]
  edit-batch-exam <examId> [--subject ...] [--chapters ...] [--date YYYY-MM-DD] [--batch ...] [--format ...] [--mcq N] [--cq N]
  log-batch-exam <examId> [--add-hours 1.5] [--completed true|false]
  prep-batch-exam <examId>                                   Auto-generate prep chain slices for exam
  delete-batch-exam <examId>

Exam Countdowns:
  list-countdowns
  add-countdown --title "HSC 2027 Final" --date 2027-04-01 [--pin true|false]
  edit-countdown <examId> [--title "..."] [--date YYYY-MM-DD] [--pin true|false]
  pin-countdown <examId>
  delete-countdown <examId>
`;

function printResult(data, asJson, humanPrinter) {
  if (asJson) {
    console.log(JSON.stringify(data, null, 2));
  } else if (humanPrinter) {
    humanPrinter(data);
  } else {
    console.log(JSON.stringify(data, null, 2));
  }
}

async function main() {
  const { command, args, flags } = parseArgs(process.argv.slice(2));
  const asJson = Boolean(flags.json);

  if (flags.help || command === 'help') {
    console.log(HELP_TEXT);
    return;
  }

  switch (command) {
    case 'auth': {
      if (flags.logout) {
        const removed = clearAuthConfig();
        printResult({ ok: true, loggedOut: true, removedFile: removed }, asJson, () =>
          console.log('Logged out. Removed local api/.chronos-auth.json credentials.')
        );
        return;
      }
      if (flags.status || (!flags['refresh-token'] && !flags.refreshToken)) {
        const status = getAuthStatus();
        printResult(status, asJson, (s) => {
          if (s.authenticated) {
            console.log(`Authenticated (${s.mode}): ${s.email || s.uid} [uid=${s.uid}]`);
          } else {
            console.log(`Not authenticated. ${s.hint || ''}`);
          }
        });
        return;
      }
      const res = await saveAuthConfig({
        uid: flags.uid || '',
        email: flags.email || '',
        refreshToken: flags['refresh-token'] || flags.refreshToken,
      });
      printResult(res, asJson, (r) =>
        console.log(`Authenticated & verified! Account: ${r.email || r.uid} (uid=${r.uid}) -> saved to api/.chronos-auth.json`)
      );
      return;
    }

    case 'summary': {
      const data = await getSummary();
      printResult(data, asJson, (s) => {
        console.log(`Chronos HSC Summary (${s.todayDate}) — ${s.email || s.uid}`);
        console.log(`Level ${s.stats.level} | ${s.stats.totalXp} XP | Streak: ${s.stats.streakDays}d`);
        console.log(
          `Chains: ${s.counts.activeChains} active / ${s.counts.chains} total | Today: ${s.counts.slicesTodayCompleted}/${s.counts.slicesToday} done | Overdue: ${s.counts.slicesOverdue}`
        );
        if (s.pinnedCountdown) {
          console.log(`Pinned Countdown: ${s.pinnedCountdown.examTitle} (${s.pinnedCountdown.targetDate}, ${s.pinnedCountdown.daysLeft}d left)`);
        }
        if (s.todaySlices.length > 0) {
          console.log('\nToday:');
          for (const sl of s.todaySlices) {
            console.log(`  [${sl.isCompleted ? 'x' : ' '}] ${sl.shortBadge} — ${sl.displayTitle} (${sl.problems}) [${sl.sliceId.slice(0, 8)}]`);
          }
        }
        if (s.overdueSlices.length > 0) {
          console.log(`\nOverdue (${s.overdueSlices.length}):`);
          for (const sl of s.overdueSlices.slice(0, 10)) {
            console.log(`  [!] ${sl.shortBadge} (${sl.daysLate}d late) — ${sl.displayTitle} [${sl.sliceId.slice(0, 8)}]`);
          }
        }
      });
      return;
    }

    case 'state': {
      const data = await getFullState();
      console.log(JSON.stringify(data, null, 2));
      return;
    }

    case 'syllabus': {
      const data = getSyllabus({ subject: flags.subject, paper: flags.paper });
      printResult(data, asJson, (d) => {
        if (!d.chapters) {
          console.log('HSC Subjects:', d.subjects.map((s) => `${s.id} (${s.fullName})`).join(', '));
          return;
        }
        console.log(`${d.subjectName} (${d.paper}):`);
        for (const ch of d.chapters) {
          console.log(`  Ch ${String(ch.chapterNumber).padStart(2, '0')}: ${ch.title}`);
        }
      });
      return;
    }

    case 'list-chains': {
      const data = await listChains({
        subject: flags.subject,
        completed: parseBoolFlag(flags.completed),
        search: flags.search,
      });
      printResult(data, asJson, (items) => {
        if (items.length === 0) return console.log('No chains found.');
        for (const c of items) {
          console.log(
            `[${c.isChainCompleted ? 'DONE' : `${c.completedSlices}/${c.totalCoreSlices}`}] ${c.subjectShortCode} Ch ${c.chapterNumber}: ${c.chapterName} (${c.startDate || '?'} -> ${c.endDate || '?'}) [id=${c.chainId.slice(0, 8)}]`
          );
        }
      });
      return;
    }

    case 'add-chain': {
      const res = await addChain({
        subject: flags.subject,
        customSubject: flags['custom-subject'] || flags.customSubject,
        paper: flags.paper,
        chapterNumber: flags.chapter ?? flags['chapter-number'],
        chapterName: flags.name ?? flags['chapter-name'],
        totalDays: flags.days ?? flags['total-days'],
        startDate: flags.start ?? flags['start-date'],
        distributionCurve: flags.curve ?? flags['distribution-curve'],
        dailyProblemTarget: flags.problems ?? flags['daily-problems'],
        energyLevel: flags.energy ?? flags['energy-level'],
        linkedPreviousChainId: flags['linked-previous'] || null,
      });
      printResult(res, asJson, (r) =>
        console.log(
          `Created chain "${r.chain.chapterName}" (${r.chain.totalDays} slices: ${r.startDate} -> ${r.endDate}) [chainId=${r.chain.chainId}]`
        )
      );
      return;
    }

    case 'edit-chain': {
      const id = args[0] || flags.id;
      if (!id) throw new Error('Usage: edit-chain <chainId> [options]');
      const res = await editChain(id, {
        subject: flags.subject,
        paper: flags.paper,
        chapterNumber: flags.chapter ?? flags['chapter-number'],
        chapterName: flags.name ?? flags['chapter-name'],
        totalDays: flags.days ?? flags['total-days'],
        startDate: flags.start ?? flags['start-date'],
        distributionCurve: flags.curve ?? flags['distribution-curve'],
        dailyProblemTarget: flags.problems ?? flags['daily-problems'],
        energyLevel: flags.energy ?? flags['energy-level'],
        rescheduleFromStartDate: parseBoolFlag(flags.reschedule),
      });
      printResult(res, asJson, (r) =>
        console.log(`Updated chain "${r.chain.chapterName}" (${r.coreSlicesUpdated} core slices) [chainId=${r.chain.chainId}]`)
      );
      return;
    }

    case 'delete-chain': {
      const id = args[0] || flags.id;
      if (!id) throw new Error('Usage: delete-chain <chainId>');
      const res = await deleteChain(id);
      printResult(res, asJson, (r) =>
        console.log(`Deleted chain "${r.chapterName}" and ${r.deletedSlicesCount} slices (tombstoned for Android sync).`)
      );
      return;
    }

    case 'spawn-echoes': {
      const id = args[0] || flags.id;
      if (!id) throw new Error('Usage: spawn-echoes <chainId> [--confidence BRUTAL|MEDIUM|EASY]');
      const res = await spawnEchoes(id, flags.confidence || 'MEDIUM');
      printResult(res, asJson, (r) => console.log(`Spawned ${r.echoesCreated} Ebbinghaus echo slices (${r.confidenceRating}).`));
      return;
    }

    case 'list-slices': {
      const data = await listSlices({
        date: flags.date,
        todayOnly: Boolean(flags.today),
        overdueOnly: Boolean(flags.overdue),
        chainId: flags.chain,
        completed: parseBoolFlag(flags.completed),
      });
      printResult(data, asJson, (items) => {
        if (items.length === 0) return console.log('No slices found.');
        for (const s of items) {
          console.log(
            `[${s.isCompleted ? 'x' : s.isOverdue ? '!' : ' '}] ${s.scheduledDate} | ${s.shortBadge} — ${s.displayTitle} (${s.problemsCompleted}/${s.problemsTarget}) [id=${s.sliceId.slice(0, 8)}]`
          );
        }
      });
      return;
    }

    case 'edit-slice': {
      const id = args[0] || flags.id;
      if (!id) throw new Error('Usage: edit-slice <sliceId> [options]');
      const res = await editSlice(id, {
        displayTitle: flags.title,
        phaseTag: flags.phase,
        date: flags.date,
        problemsTarget: flags['problems-target'] ?? flags.target,
        problemsCompleted: flags['problems-completed'],
        isCompleted: parseBoolFlag(flags.completed),
        sliceEnergyOverride: flags.energy,
        xpMultiplier: flags['xp-multiplier'],
      });
      printResult(res, asJson, (s) => console.log(`Updated slice "${s.displayTitle}" (${s.scheduledDate}) [id=${s.sliceId}]`));
      return;
    }

    case 'toggle-slice': {
      const id = args[0] || flags.id;
      if (!id) throw new Error('Usage: toggle-slice <sliceId>');
      const res = await toggleSlice(id);
      printResult(res, asJson, (r) =>
        console.log(`${r.completed ? 'Completed' : 'Reopened'} "${r.slice.displayTitle}" (XP ${r.xpDelta >= 0 ? '+' : ''}${r.xpDelta})`)
      );
      return;
    }

    case 'problems': {
      const id = args[0] || flags.id;
      if (!id) throw new Error('Usage: problems <sliceId> [--delta 1 | --set 5]');
      const res = await adjustProblems(id, {
        delta: flags.delta !== undefined ? Number(flags.delta) : 1,
        set: flags.set !== undefined ? Number(flags.set) : null,
      });
      printResult(res, asJson, (r) =>
        console.log(`Updated "${r.slice.shortBadge}": ${r.slice.problemsCompleted}/${r.slice.problemsTarget} problems (XP +${r.xpDelta})`)
      );
      return;
    }

    case 'push-slice': {
      const id = args[0] || flags.id;
      if (!id) throw new Error('Usage: push-slice <sliceId>');
      const res = await pushSlicePlusOne(id);
      printResult(res, asJson, (r) => console.log(`Pushed ${r.pushedSlicesCount} slice(s) forward by +1 day.`));
      return;
    }

    case 'delete-slice': {
      const id = args[0] || flags.id;
      if (!id) throw new Error('Usage: delete-slice <sliceId>');
      const res = await deleteSlice(id);
      printResult(res, asJson, (r) =>
        console.log(`Deleted slice ${r.deletedSliceId} (${r.reindexedCount} subsequent slices reindexed).`)
      );
      return;
    }

    case 'domino-shift': {
      const res = await dominoShift();
      printResult(res, asJson, (r) =>
        console.log(`Domino Shift complete: ${r.shiftedSlicesCount} slices across ${r.shiftedChainsCount} chains shifted.`)
      );
      return;
    }

    case 'catch-up-all': {
      const res = await catchUpAll();
      printResult(res, asJson, (r) => console.log(`Catch-Up complete: pulled ${r.caughtUpSlicesCount} overdue slice(s) to today.`));
      return;
    }

    case 'list-subjects': {
      const data = await listSubjects();
      printResult(data, asJson, (d) => {
        console.log('Built-in HSC Subjects:');
        for (const s of d.builtIn) {
          console.log(`  ${s.shortCode.padEnd(5)} ${s.fullName} (${s.id}) — ${s.linkedChainsCount} chains`);
        }
        console.log('\nCustom Subjects:');
        if (d.custom.length === 0) console.log('  (none)');
        for (const cs of d.custom) {
          console.log(`  ${cs.shortCode.padEnd(5)} ${cs.name} [${cs.color}] (${cs.isSinglePaperOnly ? '1 paper' : '2 papers'}) — ${cs.linkedChainsCount} chains [id=${cs.id.slice(0, 8)}]`);
        }
      });
      return;
    }

    case 'add-subject': {
      const res = await addCustomSubject({
        name: flags.name,
        shortCode: flags.code ?? flags['short-code'],
        color: flags.color,
        colorHex: flags['color-hex'],
        cognitiveCategory: flags.category,
        isSinglePaperOnly: parseBoolFlag(flags['single-paper'], true),
      });
      printResult(res, asJson, (s) => console.log(`Added custom subject "${s.name}" (${s.shortCode}, ${s.color}) [id=${s.id}]`));
      return;
    }

    case 'edit-subject': {
      const id = args[0] || flags.id;
      if (!id) throw new Error('Usage: edit-subject <idOrName> [--name ...] [--code ...] [--color ...]');
      const res = await editCustomSubject(
        id,
        {
          name: flags.name,
          shortCode: flags.code ?? flags['short-code'],
          color: flags.color,
          colorHex: flags['color-hex'],
          cognitiveCategory: flags.category,
          isSinglePaperOnly: parseBoolFlag(flags['single-paper']),
        },
        { recreateLinkedChains: parseBoolFlag(flags['recreate-chains'], true) }
      );
      printResult(res, asJson, (s) =>
        console.log(`Updated custom subject "${s.name}" (${s.shortCode}) [id=${s.id}, recreatedChains=${s.recreatedChainsCount}]`)
      );
      return;
    }

    case 'delete-subject': {
      const id = args[0] || flags.id;
      if (!id) throw new Error('Usage: delete-subject <idOrName>');
      const res = await deleteCustomSubject(id);
      printResult(res, asJson, (r) => console.log(`Deleted custom subject "${r.name}" (tombstoned for Android sync).`));
      return;
    }

    case 'list-batch-exams': {
      const data = await listBatchExams({ includeCompleted: !flags['active-only'] });
      printResult(data, asJson, (items) => {
        if (items.length === 0) return console.log('No batch exams found.');
        for (const e of items) {
          console.log(
            `[${e.isCompleted ? 'DONE' : `${e.daysLeft}d`}] ${e.examDate} | ${e.batchOrCoachingName} — ${e.subjectName} (${e.paperName}): ${e.chapterNumbersAndTitles} [id=${e.examId.slice(0, 8)}]`
          );
        }
      });
      return;
    }

    case 'add-batch-exam': {
      const res = await addBatchExam({
        batchOrCoachingName: flags.batch ?? flags.coaching,
        subjectName: flags.subject,
        paperName: flags.paper,
        chapterNumbersAndTitles: flags.chapters,
        examDate: flags.date,
        examFormatMode: flags.format,
        mcqCount: flags.mcq,
        cqCount: flags.cq,
      });
      printResult(res, asJson, (e) =>
        console.log(`Added batch exam "${e.subjectName}: ${e.chapterNumbersAndTitles}" on ${e.examDate} [id=${e.examId}]`)
      );
      return;
    }

    case 'edit-batch-exam': {
      const id = args[0] || flags.id;
      if (!id) throw new Error('Usage: edit-batch-exam <examId> [options]');
      const res = await editBatchExam(id, {
        batchOrCoachingName: flags.batch ?? flags.coaching,
        subjectName: flags.subject,
        paperName: flags.paper,
        chapterNumbersAndTitles: flags.chapters,
        examDate: flags.date,
        examFormatMode: flags.format,
        mcqCount: flags.mcq !== undefined ? Number(flags.mcq) : undefined,
        cqCount: flags.cq !== undefined ? Number(flags.cq) : undefined,
      });
      printResult(res, asJson, (e) => console.log(`Updated batch exam "${e.subjectName}" on ${e.examDate} [newId=${e.examId}]`));
      return;
    }

    case 'log-batch-exam': {
      const id = args[0] || flags.id;
      if (!id) throw new Error('Usage: log-batch-exam <examId> [--add-hours 1.5] [--completed true|false]');
      const res = await updateBatchExamProgress(id, {
        deltaHours: flags['add-hours'] !== undefined ? Number(flags['add-hours']) : 0,
        isCompleted: parseBoolFlag(flags.completed),
      });
      printResult(res, asJson, (e) =>
        console.log(`Updated "${e.subjectName}" batch exam: ${e.studyHoursLogged}h logged, completed=${e.isCompleted}`)
      );
      return;
    }

    case 'prep-batch-exam': {
      const id = args[0] || flags.id;
      if (!id) throw new Error('Usage: prep-batch-exam <examId>');
      const res = await createPrepSlicesForBatchExam(id);
      printResult(res, asJson, (r) =>
        console.log(`Created ${r.slices.length} exam prep slices for "${r.chain.chapterName}" [chainId=${r.chain.chainId}]`)
      );
      return;
    }

    case 'delete-batch-exam': {
      const id = args[0] || flags.id;
      if (!id) throw new Error('Usage: delete-batch-exam <examId>');
      const res = await deleteBatchExam(id);
      printResult(res, asJson, (r) => console.log(`Deleted batch exam "${r.subjectName}" (tombstoned for Android sync).`));
      return;
    }

    case 'list-countdowns': {
      const data = await listCountdowns();
      printResult(data, asJson, (items) => {
        if (items.length === 0) return console.log('No exam countdowns found.');
        for (const e of items) {
          console.log(
            `${e.isPrimaryPinned ? '[PIN]' : '     '} ${e.targetDate} (${e.daysLeft}d) — ${e.examTitle} [id=${e.examId.slice(0, 8)}]`
          );
        }
      });
      return;
    }

    case 'add-countdown': {
      const res = await addCountdown({
        examTitle: flags.title,
        targetDate: flags.date,
        isPrimaryPinned: parseBoolFlag(flags.pin, true),
      });
      printResult(res, asJson, (e) => console.log(`Added countdown "${e.examTitle}" on ${e.targetDate} [id=${e.examId}]`));
      return;
    }

    case 'edit-countdown': {
      const id = args[0] || flags.id;
      if (!id) throw new Error('Usage: edit-countdown <examId> [--title ...] [--date YYYY-MM-DD] [--pin true|false]');
      const res = await editCountdown(id, {
        examTitle: flags.title,
        targetDate: flags.date,
        isPrimaryPinned: parseBoolFlag(flags.pin),
      });
      printResult(res, asJson, (e) => console.log(`Updated countdown "${e.examTitle}" on ${e.targetDate} [newId=${e.examId}]`));
      return;
    }

    case 'pin-countdown': {
      const id = args[0] || flags.id;
      if (!id) throw new Error('Usage: pin-countdown <examId>');
      const res = await pinCountdown(id);
      printResult(res, asJson, (r) => console.log(`Pinned countdown "${r.examTitle}".`));
      return;
    }

    case 'delete-countdown': {
      const id = args[0] || flags.id;
      if (!id) throw new Error('Usage: delete-countdown <examId>');
      const res = await deleteCountdown(id);
      printResult(res, asJson, (r) => console.log(`Deleted countdown "${r.examTitle}" (tombstoned for Android sync).`));
      return;
    }

    case 'export-backup': {
      const backup = await exportBackup();
      const json = JSON.stringify(backup, null, 2);
      if (flags.out) {
        fs.writeFileSync(flags.out, json, 'utf8');
        printResult({ ok: true, outFile: flags.out, chains: backup.chains.length, slices: backup.slices.length }, asJson, () =>
          console.log(`Exported backup to ${flags.out} (${backup.chains.length} chains, ${backup.slices.length} slices).`)
        );
      } else {
        console.log(json);
      }
      return;
    }

    default:
      console.error(`Unknown command "${command}". Run with --help to see available commands.`);
      process.exitCode = 1;
  }
}

main().catch((err) => {
  const wantsJson = process.argv.includes('--json');
  if (wantsJson) {
    console.error(JSON.stringify({ ok: false, error: err.message }, null, 2));
  } else {
    console.error(`Error: ${err.message}`);
  }
  process.exitCode = 1;
});
