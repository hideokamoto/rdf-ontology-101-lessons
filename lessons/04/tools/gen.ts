// 架空の会社の業務アプリ12本分のレコードを作る。乱数は種を固定してあり、何度実行しても同じ結果になる。
// 実在の会社・人・製品とは関係がない。
import fs from 'node:fs';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(20261226);
const pick = <T>(list: T[]) => list[Math.floor(rand() * list.length)];
const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const pad = (n: number, w: number) => String(n).padStart(w, '0');

// ---- 組織 ----
const units = [
  ['U00', '本社', ''],
  ['U10', '営業本部', 'U00'], ['U11', '営業1課', 'U10'], ['U12', '営業2課', 'U10'], ['U13', '営業企画課', 'U10'],
  ['U20', '製造本部', 'U00'], ['U21', '製造課', 'U20'], ['U22', '生産管理課', 'U20'], ['U23', '品質保証課', 'U20'], ['U24', '購買課', 'U20'],
  ['U30', '開発本部', 'U00'], ['U31', '設計課', 'U30'], ['U32', '試作課', 'U30'],
  ['U40', '管理本部', 'U00'], ['U41', '総務課', 'U40'], ['U42', '人事課', 'U40'], ['U43', '経理課', 'U40'], ['U44', '情報システム課', 'U40'],
].map(([code, name, parent]) => ({ code, name, parent, head: '' }));
const leafSizes = { U11: 6, U12: 5, U13: 3, U21: 7, U22: 4, U23: 4, U24: 3, U31: 6, U32: 4, U41: 4, U42: 3, U43: 3, U44: 3 };

// ---- 社員 ----
const surnames = [
  ['佐藤', 'sato'], ['鈴木', 'suzuki'], ['高橋', 'takahashi'], ['田中', 'tanaka'], ['伊藤', 'ito'], ['渡辺', 'watanabe'],
  ['山本', 'yamamoto'], ['中村', 'nakamura'], ['小林', 'kobayashi'], ['加藤', 'kato'], ['吉田', 'yoshida'], ['山田', 'yamada'],
  ['佐々木', 'sasaki'], ['山口', 'yamaguchi'], ['松本', 'matsumoto'], ['井上', 'inoue'], ['木村', 'kimura'], ['林', 'hayashi'],
  ['斎藤', 'saito'], ['清水', 'shimizu'],
];
const givens = ['葵', '蓮', '結衣', '陽向', '凛', '湊', '芽依', '樹', '紬', '悠真', '莉子', '大和', '咲良', '颯', '澪'];
type Employee = { no: string; name: string; unit: string; title: string; login: string };
const employees: Employee[] = [];
const addEmployee = (unit: string, title: string) => {
  const i = employees.length;
  const [family, roma] = surnames[i % surnames.length];
  const given = givens[(i * 7 + Math.floor(i / surnames.length)) % givens.length];
  const emp = { no: 'E' + pad(i + 1, 3), name: `${family} ${given}`, unit, title, login: roma + pad(Math.floor(i / surnames.length) + 1, 2) };
  employees.push(emp);
  return emp;
};
addEmployee('U00', '社長');
for (const u of units.filter((x) => x.parent === 'U00')) addEmployee(u.code, '本部長');
for (const [code, size] of Object.entries(leafSizes)) {
  addEmployee(code, '課長');
  for (let k = 1; k < size; k += 1) addEmployee(code, k === 1 ? '主任' : '担当');
}
for (const u of units) u.head = employees.find((e) => e.unit === u.code && ['社長', '本部長', '課長'].includes(e.title))!.no;
const unitOf = Object.fromEntries(units.map((u) => [u.code, u]));
const empOf = Object.fromEntries(employees.map((e) => [e.no, e]));

// ---- 申請システムの利用者と、番号の対応表 ----
const approverOf = (emp: Employee) => {
  const unit = unitOf[emp.unit];
  const headNo = unit.head === emp.no ? (unit.parent ? unitOf[unit.parent].head : '') : unit.head;
  return headNo ? empOf[headNo].login : '';
};
const users = employees.map((e) => ({ login: e.login, name: e.name, email: `${e.login}@example.com`, approver: approverOf(e) }));
// 対応表から漏れている人が2人いる。入社したばかりで、まだ登録されていない想定
const unlinked = new Set([employees[23].no, employees[41].no]);
const idmap = employees.filter((e) => !unlinked.has(e.no)).map((e) => ({ login: e.login, no: e.no }));

// ---- 会議室、設備 ----
const rooms = [
  ['R201', '会議室 2A', 2, 8, 'U41'], ['R202', '会議室 2B', 2, 12, 'U41'], ['R203', '応接室', 2, 6, 'U41'],
  ['R301', '会議室 3A', 3, 10, 'U41'], ['R302', '会議室 3B', 3, 6, 'U41'], ['R303', '大会議室', 3, 30, 'U41'],
  ['R304', 'デザインレビュー室', 3, 8, 'U31'], ['R101', '製造棟ミーティング室', 1, 10, 'U21'],
  ['R102', '試作検討室', 1, 6, 'U32'], ['R103', '検査立会室', 1, 4, 'U23'],
].map(([id, name, floor, capacity, unit]) => ({ id, name, floor, capacity, unit }));
const itStaff = employees.filter((e) => e.unit === 'U44');
const gaStaff = employees.filter((e) => e.unit === 'U41');
const equipNames: [string, Employee[]][] = [
  ['プロジェクター', gaStaff], ['テレビ会議装置', itStaff], ['電子黒板', itStaff], ['書画カメラ', gaStaff], ['大型モニター', itStaff],
];
const equipment = [];
for (const room of rooms) {
  const count = Number(room.capacity) >= 10 ? 2 : room.id === 'R103' ? 0 : 1;
  const used = new Set();
  for (let k = 0; k < count; k += 1) {
    let choice = pick(equipNames);
    while (used.has(choice[0])) choice = pick(equipNames);
    used.add(choice[0]);
    equipment.push({ id: 'Q' + pad(equipment.length + 1, 2), name: choice[0], room: room.id, keeper: pick(choice[1]).no });
  }
}

// ---- 案件 ----
const projectNames = [
  ['J01', '調光デスクライト 量産立ち上げ', 'U31'], ['J02', 'バーライト120 原価低減', 'U22'], ['J03', '検査用ライト 新規開発', 'U31'],
  ['J04', '販売店向けカタログ改訂', 'U13'], ['J05', '基幹システム入れ替え', 'U44'], ['J06', '仕入先の二社購買化', 'U24'],
  ['J07', '梱包仕様の見直し', 'U23'], ['J08', '展示会出展 春', 'U11'], ['J09', '試作設備の更新', 'U32'], ['J10', '就業規則の改定', 'U42'],
];
const projects = projectNames.map(([id, name, unit]) => {
  const members = new Set([empOf[unitOf[unit].head].login]);
  const size = int(4, 8);
  while (members.size < size) members.add(pick(employees.filter((e) => e.title !== '社長')).login);
  return { id, name, unit, members: [...members] };
});

// ---- 定例予約 ----
const days = ['月', '火', '水', '木', '金'];
const hours = [9, 10, 11, 13, 14, 15, 16];
const bookings: { id: string; name: string; room: string; day: string; hour: number; by: string }[] = [];
const taken = new Set();
const book = (room: string, day: string, hour: number, by: string, name: string) => {
  const key = `${room}-${day}-${hour}`;
  if (taken.has(key)) return false;
  taken.add(key);
  bookings.push({ id: 'B' + pad(bookings.length + 1, 3), name, room, day, hour, by });
  return true;
};
book('R301', '火', 10, 'U10', '営業本部 週次定例');
book('R303', '月', 9, 'U00', '全社朝会');
book('R304', '木', 14, 'J03', '検査用ライト 設計レビュー');
book('R101', '水', 13, 'U20', '製造本部 生産会議');
while (bookings.length < 44) {
  const byUnit = rand() < 0.6;
  const by = byUnit ? pick(units.filter((u) => u.code !== 'U00')).code : pick(projects).id;
  const label = byUnit ? `${unitOf[by].name} ${pick(['定例', '進捗確認', '週次ミーティング'])}` : `${projects.find((p) => p.id === by)!.name} ${pick(['定例', '進捗会議'])}`;
  book(String(pick(rooms).id), pick(days), pick(hours), by, label);
}

// ---- 品目と部品表 ----
const suppliers = [
  ['S01', '北浜電子部品'], ['S02', '中之島ねじ製作'], ['S03', '天満樹脂工業'], ['S04', '堂島金属加工'],
  ['S05', '本町電源機器'], ['S06', '淀屋橋梱包資材'], ['S07', '船場光学'], ['S08', '心斎橋ばね'],
].map(([id, name]) => ({ id, name: `${name}（架空）` }));

const bomText = `
P-101 デスクライト スタンダード: A-10*1 A-20*1 A-30*1 A-40*1 C-900*1
P-102 デスクライト クランプ: A-10*1 A-20*1 A-31*1 A-40*1 C-900*1
P-103 フロアライト: A-11*1 A-21*1 A-32*1 A-41*1 C-901*1
P-104 作業灯 ダブル: A-10*2 A-22*1 A-31*1 A-41*1 C-901*1
P-105 バーライト 60cm: A-12*1 A-40*1 C-902*2 C-900*1
P-106 バーライト 120cm: A-12*2 A-50*1 A-41*1 C-902*4 C-901*1
P-107 検査用ライト: A-11*1 A-20*1 A-30*1 A-41*1 C-903*1 C-900*1
P-108 デスクライト 調光: A-10*1 A-20*1 A-30*1 A-42*1 C-900*1
A-10 灯具ユニットS: A-60*1 C-100*1 C-110*1 C-200*4
A-11 灯具ユニットL: A-61*1 C-101*1 C-111*1 C-200*6
A-12 バー灯具60: A-60*2 C-112*1 C-102*1 C-200*8
A-60 LED基板組立S: C-300*6 C-310*1 C-320*1
A-61 LED基板組立L: C-300*12 C-311*1 C-320*2
A-20 アーム組立: C-400*2 C-410*2 C-420*2 C-201*4
A-21 ポール組立: C-401*3 C-411*2 C-201*6
A-22 ダブルアーム組立: A-20*2 C-412*1 C-201*4
A-30 台座組立: C-500*1 C-510*1 C-520*4 C-201*2
A-31 クランプ組立: C-501*1 C-511*1 C-521*2
A-32 台座組立L: C-502*1 C-510*2 C-520*6 C-201*4
A-40 電源ユニット: C-600*1 C-610*1 C-620*1 C-320*1
A-41 電源ユニットL: C-601*1 C-610*1 C-620*1 C-320*2
A-42 調光電源ユニット: A-40*1 C-630*1 C-640*1
A-50 連結ユニット: C-650*1 C-320*2 C-200*4
`;
const partNames = {
  'C-100': ['レンズS', 'S07'], 'C-101': ['レンズL', 'S07'], 'C-102': ['拡散カバー60', 'S07'],
  'C-110': ['灯具ケースS', 'S03'], 'C-111': ['灯具ケースL', 'S03'], 'C-112': ['アルミバー60', 'S04'],
  'C-200': ['ねじ M3', 'S02'], 'C-201': ['ねじ M4', 'S02'],
  'C-300': ['LEDモジュール', 'S01'], 'C-310': ['基板S', 'S01'], 'C-311': ['基板L', 'S01'], 'C-320': ['コネクタ 2P', 'S01'],
  'C-400': ['アームパイプ', 'S04'], 'C-401': ['ポールパイプ', 'S04'], 'C-410': ['関節ジョイント', 'S04'], 'C-411': ['ポール継手', 'S04'],
  'C-412': ['分岐ブラケット', 'S04'], 'C-420': ['ばね', 'S08'],
  'C-500': ['台座プレート', 'S04'], 'C-501': ['クランプ本体', 'S04'], 'C-502': ['台座プレートL', 'S04'], 'C-510': ['おもり', 'S04'],
  'C-511': ['締付ノブ', 'S03'], 'C-520': ['ゴム足', 'S03'], 'C-521': ['保護パッド', 'S03'],
  'C-600': ['ACアダプタ 12V', 'S05'], 'C-601': ['ACアダプタ 24V', 'S05'], 'C-610': ['電源ケーブル', 'S05'], 'C-620': ['スイッチ', 'S05'],
  'C-630': ['調光基板', 'S01'], 'C-640': ['調光つまみ', 'S03'], 'C-650': ['連結ケーブル', 'S05'],
  'C-900': ['梱包箱S', 'S06'], 'C-901': ['梱包箱L', 'S06'], 'C-902': ['取付金具', 'S04'], 'C-903': ['拡散フィルター', 'S07'],
};
const discontinued = new Set(['C-640']);
const items = [];
const bom = [];
for (const line of bomText.trim().split('\n')) {
  const [head, rest] = line.split(': ');
  const [code, ...nameParts] = head.split(' ');
  items.push({ code, name: nameParts.join(' '), kind: code.startsWith('P') ? '商品' : '中間品', supplier: '', stock: code.startsWith('P') ? int(0, 6) : int(0, 20), status: '現行' });
  for (const part of rest.split(' ')) {
    const [child, qty] = part.split('*');
    bom.push({ parent: code, child, qty: Number(qty) });
  }
}
for (const [code, [name, supplier]] of Object.entries(partNames)) {
  const perUnit = /ねじ|LED|ゴム足|コネクタ/.test(name) ? int(150, 900) : int(10, 160);
  items.push({ code, name, kind: '購入部品', supplier, stock: perUnit, status: discontinued.has(code) ? '廃番' : '現行' });
}

// ---- 受注 ----
const products = items.filter((i) => i.kind === '商品');
const orders = [];
for (let k = 0; k < 14; k += 1) {
  orders.push({
    id: 'O-' + (1001 + k),
    product: products[(k * 3) % products.length].code,
    qty: pick([20, 30, 40, 50, 60, 80, 120]),
    due: `2027-0${int(1, 3)}-${pad(int(5, 27), 2)}`,
    status: k < 3 ? '出荷済み' : '未出荷',
  });
}

const apps = [
  { id: 'jinji', label: '人事マスタ', note: '社員番号で管理', fields: [['no', '社員番号'], ['name', '氏名'], ['unit', '所属部署'], ['title', '役職']],
    records: employees.map(({ no, name, unit, title }) => ({ no, name, unit, title })) },
  { id: 'soshiki', label: '組織マスタ', note: '部署と上位部署', fields: [['code', '部署コード'], ['name', '部署名'], ['parent', '上位部署'], ['head', '部署長']], records: units },
  { id: 'shinsei', label: '申請システムの利用者', note: 'ログインIDで管理', fields: [['login', 'ログインID'], ['name', '氏名'], ['email', 'メール'], ['approver', '承認者']], records: users },
  { id: 'idmap', label: '番号の対応表', note: 'ログインIDと社員番号', fields: [['login', 'ログインID'], ['no', '社員番号']], records: idmap },
  { id: 'kaigishitsu', label: '会議室台帳', note: '', fields: [['id', '部屋ID'], ['name', '名称'], ['floor', '階'], ['capacity', '定員'], ['unit', '管理部署']], records: rooms },
  { id: 'setsubi', label: '設備台帳', note: '', fields: [['id', '設備ID'], ['name', '名称'], ['room', '設置場所'], ['keeper', '管理担当']], records: equipment },
  { id: 'teirei', label: '定例予約', note: '毎週の予約', fields: [['id', '予約ID'], ['name', '名称'], ['room', '部屋'], ['day', '曜日'], ['hour', '開始時'], ['by', '主催']], records: bookings },
  { id: 'anken', label: '案件管理', note: 'メンバーはログインID', fields: [['id', '案件ID'], ['name', '案件名'], ['unit', '主管部署'], ['members', 'メンバー']], records: projects },
  { id: 'hinmoku', label: '品目マスタ', note: '商品・中間品・購入部品', fields: [['code', '品番'], ['name', '品名'], ['kind', '区分'], ['supplier', '仕入先'], ['stock', '在庫'], ['status', '状態']], records: items },
  { id: 'buhinhyo', label: '部品表', note: '親1個あたりの員数', fields: [['parent', '親品番'], ['child', '子品番'], ['qty', '員数']], records: bom },
  { id: 'shiiresaki', label: '仕入先マスタ', note: '', fields: [['id', '仕入先ID'], ['name', '名称']], records: suppliers },
  { id: 'juchu', label: '受注', note: '', fields: [['id', '受注ID'], ['product', '商品'], ['qty', '数量'], ['due', '納期'], ['status', '状態']], records: orders },
];
fs.writeFileSync(new URL('../data/apps.json', import.meta.url), JSON.stringify({ apps }, null, 1));
console.log(apps.map((a) => `${a.label} ${a.records.length}`).join(' / '));
