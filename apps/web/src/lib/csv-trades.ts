/**
 * Parse a user-provided CSV of trades into the shape `/chain/build` expects.
 *
 * Supported header (case-insensitive, any order):
 *   executed_at, instrument, side, qty, price[, ibkr_exec_id, ibkr_account]
 *
 * Aliases:
 *   - `date`, `time`, `timestamp` -> executed_at
 *   - `symbol`, `ticker`          -> instrument
 *   - `quantity`, `shares`        -> qty
 *   - `direction`, `action`       -> side
 *
 * Returns parsed trades + per-row errors. We collect ALL errors so the user
 * doesn't fix one and discover another. UI shows the first few.
 */

export type ParsedTrade = {
  instrument: string;
  side: 'buy' | 'sell';
  qty: string;
  price: string;
  executed_at: string;
  ibkr_exec_id?: string;
  ibkr_account?: string;
};

export type ParseError = {
  line: number; // 1-based, header is line 1
  message: string;
};

export type ParseResult = {
  trades: ParsedTrade[];
  errors: ParseError[];
};

const HEADER_ALIASES: Record<string, keyof ParsedTrade> = {
  executed_at: 'executed_at',
  executedat: 'executed_at',
  date: 'executed_at',
  time: 'executed_at',
  timestamp: 'executed_at',
  datetime: 'executed_at',
  instrument: 'instrument',
  symbol: 'instrument',
  ticker: 'instrument',
  side: 'side',
  direction: 'side',
  action: 'side',
  qty: 'qty',
  quantity: 'qty',
  shares: 'qty',
  size: 'qty',
  price: 'price',
  exec_id: 'ibkr_exec_id',
  execution_id: 'ibkr_exec_id',
  ibkr_exec_id: 'ibkr_exec_id',
  account: 'ibkr_account',
  ibkr_account: 'ibkr_account',
};

const REQUIRED: (keyof ParsedTrade)[] = ['executed_at', 'instrument', 'side', 'qty', 'price'];

export function parseTradesCsv(input: string): ParseResult {
  const errors: ParseError[] = [];
  const trades: ParsedTrade[] = [];

  const lines = input
    .split(/\r?\n/)
    .map((l, i) => ({ text: l, line: i + 1 }))
    .filter((l) => l.text.trim().length > 0);

  if (lines.length === 0) {
    return { trades, errors: [{ line: 1, message: 'No data found.' }] };
  }
  if (lines.length === 1) {
    return {
      trades,
      errors: [{ line: 1, message: 'CSV must contain a header row and at least one trade.' }],
    };
  }

  const header = splitCsvRow(lines[0]!.text).map((h) => h.trim().toLowerCase());
  const columnMap: (keyof ParsedTrade | null)[] = header.map((h) => HEADER_ALIASES[h] ?? null);

  const presentFields = new Set(columnMap.filter((c): c is keyof ParsedTrade => c !== null));
  for (const req of REQUIRED) {
    if (!presentFields.has(req)) {
      errors.push({
        line: 1,
        message: `Missing required column: ${req} (aliases: ${aliasesFor(req).join(', ')})`,
      });
    }
  }
  if (errors.length > 0) return { trades, errors };

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]!;
    const cells = splitCsvRow(line.text);
    if (cells.length === 0) continue;
    if (cells.length < header.length) {
      errors.push({
        line: line.line,
        message: `Expected ${header.length} columns, got ${cells.length}.`,
      });
      continue;
    }
    const row: Partial<ParsedTrade> = {};
    for (let c = 0; c < header.length; c++) {
      const field = columnMap[c];
      if (!field) continue;
      const raw = cells[c]?.trim() ?? '';
      if (raw === '' && (field === 'ibkr_exec_id' || field === 'ibkr_account')) continue;
      if (field === 'side') {
        const v = raw.toLowerCase();
        if (v === 'buy' || v === 'b' || v === 'long' || v === 'bot') {
          row.side = 'buy';
        } else if (v === 'sell' || v === 's' || v === 'short' || v === 'sld') {
          row.side = 'sell';
        } else {
          errors.push({ line: line.line, message: `Invalid side: "${raw}"` });
        }
        continue;
      }
      if (field === 'executed_at') {
        const date = new Date(raw);
        if (isNaN(date.getTime())) {
          errors.push({ line: line.line, message: `Invalid executed_at: "${raw}"` });
          continue;
        }
        row.executed_at = date.toISOString();
        continue;
      }
      if (field === 'qty' || field === 'price') {
        // Positive decimal only. The engine rejects non-positive qty/price
        // with a 400; surfacing the rule client-side gives the user a clear
        // per-row error instead of one cryptic engine response.
        if (!/^\d+(\.\d+)?$/.test(raw) || Number(raw) <= 0) {
          errors.push({
            line: line.line,
            message: `Invalid ${field}: "${raw}" (must be a positive number; shorts go in "side")`,
          });
          continue;
        }
        // Engine accepts strings — preserve precision exactly as entered.
        row[field] = raw;
        continue;
      }
      row[field] = raw;
    }

    for (const req of REQUIRED) {
      if (row[req] === undefined) {
        errors.push({ line: line.line, message: `Missing ${req}` });
      }
    }
    if (errors.find((e) => e.line === line.line)) continue;
    trades.push(row as ParsedTrade);
  }

  return { trades, errors };
}

function splitCsvRow(line: string): string[] {
  // Minimal RFC 4180-ish: support quoted strings with embedded commas.
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function aliasesFor(field: keyof ParsedTrade): string[] {
  return Object.entries(HEADER_ALIASES)
    .filter(([, v]) => v === field)
    .map(([k]) => k);
}
