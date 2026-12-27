// Claude に、グラフをたどるツールを渡して答えさせる。
// ツールは tools.ts の関数そのもの。Claude はグラフを直接は見ず、ツールの返り値だけを見る。

import * as tools from './tools.ts';
import { uri } from './mapping.ts';
import type { CheckWorld, Evidence, Person } from './tools.ts';

export const INSTRUCTIONS = [
  'あなたは、ある会社の業務データを引いて答える案内役です。',
  '必ずツールを使って事実を引き、ツールが返した内容だけで答えてください。',
  'ツールが空や null を返したら、「データにない」「分からない」と答えてください。推測や一般知識で補ってはいけません。',
  '人は find_people、部屋は list_rooms、受注は list_orders で ID を引いてから、ほかのツールに渡します。',
  '発注書を作るよう頼まれたら、必ず validate_purchase_order にかけ、ok が true のものだけを答えに出してください。false なら problems を読んで直し、もう一度かけます。',
  '答えは日本語で4文以内。最後に「根拠:」として、使った ID を並べてください。',
].join('\n');

const trim = (e: Evidence | null) => e && {
  how: e.how,
  ...(e.rule ? { rule: e.rule } : { source: e.source }),
};
const who = (p: Person) => ({ name: p.name, employeeNo: p.no || null, login: p.login || null, unit: p.unit?.name ?? null, title: p.title || null });

/** LLM が決めた引数。形は inputSchema で伝えてあるが、そのとおりに来るとは限らない */
type Input = Record<string, any>;
type ToolBase = { name: string; description: string; inputSchema: { type: string; properties: object; required?: string[] } };
type ToolDefinition = ToolBase & { run(input: Input): unknown };
/** Claude に渡す形のツール */
export type AgentTool = ToolBase & { execute(input: Input): unknown };

/** 文字列の引数1つ分の説明 */
const textParam = (description: string) => ({ type: 'string', description });

/** ツールの定義。Claude への受け渡しも、テストも、この一覧を使う */
export function toolDefinitions(world: CheckWorld): ToolDefinition[] {
  return [
    {
      name: 'find_people',
      description: '氏名の一部、社員番号、ログインIDから人を探す。社員番号とログインIDが対応表で結ばれていれば、1人にまとめて返す。',
      inputSchema: {
        type: 'object',
        properties: {
          text: {
            type: 'string',
          },
        },
        required: ['text'],
      },
      run: ({ text }) => tools.findPeople(world, String(text ?? '')).map(who),
    },
    {
      name: 'list_rooms',
      description: '会議室の一覧を返す。',
      inputSchema: {
        type: 'object',
        properties: {},
      },
      run: () => tools.listRooms(world).map(({ id, name, capacity, floor }) => ({ id, name, capacity, floor })),
    },
    {
      name: 'room_request_stakeholders',
      description: '会議室の利用申請について、承認者と、承認経路に載らない関係者（同じ枠の定例の主催者と参加者、部屋の管理部署の長、設備の管理担当、案件のメンバー）を返す。',
      inputSchema: {
        type: 'object',
        properties: {
          applicant_login: textParam('申請者のログインID'),
          room_id: textParam('例：R301'),
          day: textParam('月・火・水・木・金 のどれか'),
          hour: {
            type: 'integer',
            description: '開始時。9、10、11、13、14、15、16 のどれか',
          },
          project_id: textParam('案件ID。なければ省く'),
        },
        required: ['applicant_login', 'room_id', 'day', 'hour'],
      },
      run: (input) => {
        const r = tools.roomRequest(world, {
          applicant: uri.user(String(input.applicant_login)),
          room: uri.room(String(input.room_id)),
          day: String(input.day),
          hour: Number(input.hour),
          project: input.project_id ? uri.project(String(input.project_id)) : null,
        });
        return {
          approver: r.approver ? who(r.approver.who) : null,
          conflictingBookings: r.conflicts.map((c) => ({ name: c.name, organizer: c.by.name, participants: c.participants })),
          summary: r.summary,
          stakeholders: r.stakeholders.map((s) => ({ ...who(s.who), reasons: s.reasons.map((x) => ({ role: x.role, text: x.text, evidence: x.evidence.map(trim) })) })),
        };
      },
    },
    {
      name: 'list_orders',
      description: '受注の一覧を返す。',
      inputSchema: {
        type: 'object',
        properties: {},
      },
      run: () => tools.listOrders(world).map((o) => ({ id: o.id, product: `${o.product.code} ${o.product.name}`, qty: o.qty, due: o.due, status: o.status })),
    },
    {
      name: 'order_requirements',
      description: '受注1件について、末端の部品ごとの必要数、在庫、不足数、仕入先、状態（現行・廃番）、ほかの未出荷受注での必要数を返す。',
      inputSchema: {
        type: 'object',
        properties: {
          order_id: textParam('例：O-1006'),
        },
        required: ['order_id'],
      },
      run: ({ order_id }) => {
        const r = tools.orderRequirements(world, uri.order(String(order_id)));
        if (!r) return null;
        return {
          order: {
            id: r.order.id,
            product: `${r.order.product.code} ${r.order.product.name}`,
            qty: r.order.qty,
            due: r.order.due,
          },
          summary: r.summary,
          parts: r.parts.map((p) => ({ code: p.code, name: p.name, need: p.need, stock: p.stock, short: p.short, status: p.status, supplier: p.supplier?.id ?? null, otherOrders: p.others, shortWithOtherOrders: p.shortWithOthers })),
        };
      },
    },
    {
      name: 'where_used',
      description: 'その品目を、どこかの階層で使っている商品を返す。',
      inputSchema: {
        type: 'object',
        properties: {
          item_code: textParam('例：C-640'),
        },
        required: ['item_code'],
      },
      run: ({ item_code }) => tools.whereUsed(world, uri.item(String(item_code))).map((x) => ({ code: x.code, name: x.name, evidence: trim(x.evidence) })),
    },
    {
      name: 'validate_purchase_order',
      description: '発注書の下書きを検証する。登録はしない。ok が false なら登録できない。',
      inputSchema: {
        type: 'object',
        properties: {
          supplier_id: textParam('例：S02'),
          user_login: textParam('担当のログインID'),
          due: textParam('希望納期。YYYY-MM-DD'),
          lines: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                item_code: {
                  type: 'string',
                },
                qty: {
                  type: 'integer',
                },
              },
              required: ['item_code', 'qty'],
            },
          },
        },
        required: ['supplier_id', 'user_login', 'due', 'lines'],
      },
      run: (input) => {
        const lines: Input[] = Array.isArray(input.lines) ? input.lines : [];
        const turtle = tools.poTurtle([{ id: 'DRAFT', supplier: input.supplier_id, user: input.user_login, due: input.due, lines: lines.map((l) => ({ item: l.item_code, qty: l.qty })) }]);
        const r = tools.validatePurchaseOrder(world, turtle);
        return {
          ok: r.ok,
          problems: [
            ...r.results.map((x) => ({ where: tools.shorten(x.focus), field: tools.shorten(x.path), message: x.message, value: x.value })),
            ...r.extra.map((x) => ({ where: tools.shorten(x.focus), message: x.message })),
          ],
        };
      },
    },
  ];
}

/** Claude に渡す形にする。record は、呼び出しを画面に出すための関数 */
export function agentTools(world: CheckWorld, record: (entry: { tool: string; args: Input; result: unknown }) => void): AgentTool[] {
  return toolDefinitions(world).map((def) => ({
    name: def.name,
    description: def.description,
    inputSchema: def.inputSchema,
    execute(input) {
      const result = def.run(input ?? {});
      record({ tool: def.name, args: input ?? {}, result });
      return result;
    },
  }));
}

/** Claude に文を送る関数。答えの途中の文が届くたびに onText を呼ぶ */
type AskOptions = { onText?: (part: { text: string }) => void; signal?: AbortSignal };
export type Sample = (prompt: string, options: AskOptions & { tools: AgentTool[]; cache: boolean }) => Promise<{ text: string }>;

/** 質問を Claude に送る。sample は claude.use("sample") が返した関数 */
export async function ask(sample: Sample, question: string, { toolList, onText, signal }: AskOptions & { toolList: AgentTool[] }) {
  return sample(`${INSTRUCTIONS}\n\n質問: ${question}`, { tools: toolList, onText, signal, cache: false });
}
