import { detectWorkingAndOverHours } from './absenFunction';
import { writeSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import clipboard from 'clipboardy';

type AttendanceRow = string[];

const HEADERS = ['Tanggal', 'id_finder', 'nama', 'departemen', 'masuk', 'keluar', 'istirahat', 'lembur', 'jk'];

function argValue(name: string): string | undefined {
  const index = Bun.argv.indexOf(name);
  return index >= 0 ? Bun.argv[index + 1] : undefined;
}

function parseDate(value: string): Date {
  // Parse YYYY-MM-DD as a local date to preserve weekday calculations.
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error('Date must use YYYY-MM-DD format.');
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(date.getTime())) throw new Error('Invalid date.');
  return date;
}

function formatFingerDate(date: Date): string {
  return `${date.getMonth() + 1}/${date.getDate()}/${date.getFullYear()}`;
}

function escapeTsv(value: unknown): string {
  return String(value ?? '').replace(/\t/g, ' ').replace(/\r?\n/g, ' ');
}

function parseFirstTable(html: string): AttendanceRow[] | null {
  // Lightweight table parser for the simple HTML table returned by the Finger page.
  // Handles both <th> and <td>, and strips nested markup.
  const table = html.match(/<table\b[^>]*>[\s\S]*?<\/table>/i)?.[0];
  if (!table) return null;
  const rows: AttendanceRow[] = [];
  for (const rowMatch of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells: string[] = [];
    for (const cellMatch of rowMatch[1].matchAll(/<(?:td|th)\b[^>]*>([\s\S]*?)<\/(?:td|th)>/gi)) {
      const text = cellMatch[1]
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/<[^>]*>/g, '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .trim();
      cells.push(text);
    }
    if (cells.length) rows.push(cells);
  }
  return rows.length ? rows : null;
}

async function fetchDepartment(date: Date, departmentId: number, baseUrl: string, cookie: string): Promise<{ rows: string[][]; warnings: string[] }> {
  const dateParameter = formatFingerDate(date);
  const endpoint = new URL('/finger/index.php/test11', baseUrl);
  const body = new URLSearchParams({
    tgl: dateParameter,
    dept: String(departmentId),
    dibuat: '',
    mengetahui: '',
  });

  const response = await fetch(endpoint, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'content-type': 'application/x-www-form-urlencoded',
      cookie,
      referer: endpoint.toString(),
      'user-agent': 'Mozilla/5.0 (compatible; Bun attendance client)',
    },
    body,
  });

  if (!response.ok) throw new Error(`HTTP ${response.status} while fetching department ${departmentId}`);
  if (/\/login(?:[/?#]|$)/i.test(new URL(response.url).pathname)) {
    throw new Error('Session expired or invalid. Please update FINGER_COOKIE from a logged-in browser session.');
  }

  const html = await response.text();
  const data = parseFirstTable(html);
  if (!data) throw new Error(`Could not find an attendance table for department ${departmentId}.`);

  const output: string[][] = [HEADERS];
  const warnings: string[] = [];
  const isSunday = date.getDay() === 0;

  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    if (row.length < 9) continue;

    const checkIn = row[6] ?? '';
    const checkOut = row[7] ?? '';
    const detectHour = detectWorkingAndOverHours(date, departmentId, Number(row[8]), checkIn, checkOut);

    if (isSunday && Number(detectHour.workingHours) <= 0) continue;

    if (!checkIn || !checkOut) {
      warnings.push(`${row[2] ?? '(unknown name)'}: missing fingerprint${!checkIn ? ' IN' : ''}${!checkOut ? ' OUT' : ''}`);
    }

    const peopleName = (row[2] ?? '').replace(',', '. ');
    output.push([
      dateParameter,
      String(Number(row[1])),
      peopleName,
      row[3] ?? '',
      checkIn,
      checkOut,
      String(detectHour.restHour ?? ''),
      String(detectHour.overTime ?? ''),
      String(detectHour.stdHour ?? ''),
    ]);
  }

  return { rows: output, warnings };
}

async function main() {
  const dateArg = argValue('--date');
  const departmentsArg = argValue('--departments');
  const date = parseDate(dateArg ?? '');
  const departments = (departmentsArg ?? '').split(',').map(x => Number(x.trim())).filter(Number.isInteger);
  if (!departments.length) throw new Error('Provide departments, e.g. --departments 392,4593');

  const baseUrl = (process.env.FINGER_URL ?? 'http://192.168.8.7:8080').replace(/\/$/, '');
  const cookie = process.env.FINGER_COOKIE?.trim();
  if (!cookie) throw new Error('FINGER_COOKIE is not set. Set it to the Cookie header from your logged-in Finger session.');

  const allRows: string[][] = [];
  const allWarnings: string[] = [];

  for (let i = 0; i < departments.length; i++) {
    const departmentId = departments[i];
    console.log(`Fetching department ${i + 1}/${departments.length}: ${departmentId}...`);
    const result = await fetchDepartment(date, departmentId, baseUrl, cookie);
    // Keep one header row when combining multiple departments.
    allRows.push(...(i === 0 ? result.rows : result.rows.slice(1)));
    allWarnings.push(...result.warnings);
  }

  if (allWarnings.length) {
    console.warn('\nFingerprint warnings:');
    for (const warning of allWarnings) console.warn(` - ${warning}`);
    const rl = createInterface({ input: stdin, output: stdout });
    const answer = await rl.question('\nContinue and copy the attendance data to clipboard? [y/N] ');
    rl.close();
    if (!/^y(es)?$/i.test(answer.trim())) {
      console.log('Cancelled. Clipboard was not changed.');
      return;
    }
  }

  const tsv = allRows.map(row => row.map(escapeTsv).join('\t')).join('\n');
  await clipboard.write(tsv);
  console.log(`\nCopied ${Math.max(0, allRows.length - 1)} attendance rows to clipboard.`);
  console.log('Open Excel or Google Sheets, select the destination cell, and press Ctrl+V.');
}

main().catch(error => {
  console.error(`\nError: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
