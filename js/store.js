// 存档：全部放在一个键里。浏览器不让存的时候（隐私模式等）退回到内存，游戏照常能玩
const KEY = 'punpun_minis_v1';
let data = null;

function load() {
  if (data) return data;
  try {
    data = JSON.parse(localStorage.getItem(KEY)) || {};
  } catch (_) {
    data = {};
  }
  if (typeof data !== 'object' || Array.isArray(data)) data = {};
  return data;
}

export const store = {
  get(key, fallback) {
    const v = load()[key];
    return v === undefined || v === null ? fallback : v;
  },
  set(key, value) {
    load()[key] = value;
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (_) {}
  },
  del(key) {
    this.set(key, undefined);
  },
  // 记录：lower 为真时越小越好（用时），返回是不是新纪录
  record(key, value, lower = false) {
    const old = Number(this.get(`best.${key}`, NaN));
    const better = Number.isNaN(old) ? value > 0 : lower ? value < old : value > old;
    if (better) this.set(`best.${key}`, value);
    return better;
  },
  best(key) {
    return this.get(`best.${key}`, 0);
  },
};
