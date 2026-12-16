import { LEVELS, LOGICAL_HEIGHT, LOGICAL_WIDTH } from './levels.js';

export { LOGICAL_HEIGHT, LOGICAL_WIDTH };

export const TIE_RADIUS = 34;
export const PEG_WRAP_RADIUS = 30;
export const LOOSE_HIT_RADIUS = 32;
export const KNOT_HIT_RADIUS = 28;
export const UNTIE_DISTANCE = 22;
export const PULL_OVERDRAG = 1.22;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const copyPoint = (point) => ({ x: point.x, y: point.y });
const clone = (value) => JSON.parse(JSON.stringify(value));

export function pullAxisVector(plush) {
  const [x, y] = plush.pullAxis;
  const length = Math.hypot(x, y) || 1;
  return { x: x / length, y: y / length };
}

export class YarnGame {
  constructor(levels = LEVELS) {
    if (!Array.isArray(levels) || levels.length === 0) {
      throw new Error('YarnGame 至少需要一个关卡');
    }
    this.levels = levels;
    this.levelIndex = 0;
    this.loadLevel(0);
  }

  loadLevel(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.levels.length) {
      throw new RangeError(`关卡索引超出范围：${index}`);
    }
    this.levelIndex = index;
    this.level = clone(this.levels[index]);
    this.goal = this.level.goal || { type: 'reach' };
    this.pegs = this.level.pegs.map((peg) => ({ ...peg }));
    this.gates = (this.level.gates || []).map((gate) => ({ ...gate }));
    this.plushies = this.level.plushies.map((plush) => ({
      ...plush,
      scale: plush.scale ?? 1,
      pull: 0,
      tiedTo: null,
      route: [],
      looseEnd: null,
      unraveled: false
    }));
    this.targets = this.level.targets.map((target) => ({
      ...target,
      gearRatio: target.gearRatio ?? 1,
      pullSum: 0,
      travel: 0,
      progress: 0,
      tiedBy: [],
      latched: false
    }));
    this.status = 'playing';
    this.failedPlushId = null;
    this.interaction = null;
    this.blockedHint = null;

    for (const plush of this.plushies) {
      const body = this.getBodyGeometry(plush);
      plush.looseEnd = {
        x: body.anchor.x + plush.looseOffset.x * plush.scale,
        y: body.anchor.y + plush.looseOffset.y * plush.scale
      };
    }
    this.recomputeTargets();
  }

  reset() {
    this.loadLevel(this.levelIndex);
  }

  getLevelSummaries() {
    return this.levels.map((level, index) => ({
      index,
      id: level.id,
      title: level.title
    }));
  }

  getPlush(id) {
    const plush = this.plushies.find((item) => item.id === id);
    if (!plush) throw new Error(`找不到绒绒：${id}`);
    return plush;
  }

  getTarget(id) {
    const target = this.targets.find((item) => item.id === id);
    if (!target) throw new Error(`找不到机关：${id}`);
    return target;
  }

  getPeg(id) {
    return this.pegs.find((peg) => peg.id === id) || null;
  }

  isGateOpen(gateId) {
    const gate = this.gates.find((item) => item.id === gateId);
    if (!gate) return true;
    return Boolean(this.getTarget(gate.opensWhen).latched);
  }

  getBodyGeometry(plush) {
    const scale = plush.scale ?? 1;
    const axis = pullAxisVector(plush);
    const displacement = plush.pull * 0.8;
    const x = plush.x + axis.x * displacement;
    const y = plush.restY + axis.y * displacement;
    const stretch = plush.pull / plush.maxPull;
    const radius = (50 - 16 * clamp(stretch, 0, 1.2)) * scale;
    return {
      x,
      y,
      radius,
      stretch,
      axis,
      anchor: { x: x + 24 * scale, y: y - 2 * scale },
      loop: { x: x + 38 * scale, y: y + 8 * scale }
    };
  }

  getTargetGeometry(target) {
    if (target.latched) {
      const latchedTravel = clamp(target.required * target.gearRatio, 0, target.maxTravel);
      return {
        x: target.startX - latchedTravel,
        y: target.loopY,
        pullSum: target.required,
        travel: latchedTravel,
        progress: 1
      };
    }
    const pullSum = this.getTargetPullSum(target.id);
    const travel = clamp(pullSum * target.gearRatio, 0, target.maxTravel);
    return {
      x: target.startX - travel,
      y: target.loopY,
      pullSum,
      travel,
      progress: clamp(pullSum / target.required, 0, 1)
    };
  }

  followsTarget(plush, targetId, visited = new Set()) {
    if (visited.has(plush.id)) return false;
    visited.add(plush.id);
    if (!plush.tiedTo) return false;
    if (plush.tiedTo.type === 'target') return plush.tiedTo.id === targetId;
    const next = this.plushies.find((item) => item.id === plush.tiedTo.id);
    return next ? this.followsTarget(next, targetId, visited) : false;
  }

  getContributors(targetId) {
    return this.plushies.filter((plush) => this.followsTarget(plush, targetId));
  }

  getTargetPullSum(targetId) {
    return this.getContributors(targetId).reduce((sum, plush) => sum + plush.pull, 0);
  }

  getTargetForPlush(plushId, visited = new Set()) {
    if (visited.has(plushId)) return null;
    visited.add(plushId);
    const plush = this.getPlush(plushId);
    if (!plush.tiedTo) return null;
    if (plush.tiedTo.type === 'target') return this.getTarget(plush.tiedTo.id);
    return this.getTargetForPlush(plush.tiedTo.id, visited);
  }

  getTiePoint(plush) {
    if (!plush.tiedTo) return null;
    if (plush.tiedTo.type === 'target') {
      const target = this.getTarget(plush.tiedTo.id);
      const geometry = this.getTargetGeometry(target);
      const index = target.tiedBy.indexOf(plush.id);
      const count = target.tiedBy.length;
      if (index < 0 || count <= 1) return { x: geometry.x, y: geometry.y };
      const step = count === 2 ? 0.9 : 0.8;
      const angle = Math.PI + (index - (count - 1) / 2) * step;
      return {
        x: geometry.x + Math.cos(angle) * 18,
        y: geometry.y + Math.sin(angle) * 18
      };
    }
    const other = this.getPlush(plush.tiedTo.id);
    return this.getBodyGeometry(other).loop;
  }

  recomputeTargets() {
    const newlyLatched = [];
    for (const target of this.targets) {
      const geometry = this.getTargetGeometry(target);
      target.pullSum = geometry.pullSum;
      target.travel = geometry.travel;
      target.progress = geometry.progress;
      if (target.latch && !target.latched && geometry.progress >= 1) {
        target.latched = true;
        newlyLatched.push(target.id);
        const latched = this.getTargetGeometry(target);
        target.pullSum = latched.pullSum;
        target.travel = latched.travel;
        target.progress = latched.progress;
      }
    }
    return newlyLatched;
  }

  checkGoal() {
    if (this.goal.type === 'latchAll') {
      return this.targets.every((target) => target.latched);
    }
    if (this.goal.type === 'latchAllAndUntie') {
      return (
        this.targets.every((target) => target.latched) &&
        this.plushies.every((plush) => !plush.tiedTo)
      );
    }
    return this.targets.some((target) => target.progress >= 1);
  }

  addPegIfNear(plush, point) {
    for (const peg of this.pegs) {
      if (plush.route.includes(peg.id)) continue;
      if (distance(point, peg) <= PEG_WRAP_RADIUS) {
        plush.route.push(peg.id);
        return peg.id;
      }
    }
    return null;
  }

  hitTest(point) {
    if (this.status !== 'playing') return null;

    let bestKnot = null;
    for (const plush of this.plushies) {
      if (!plush.tiedTo) continue;
      const tiePoint = this.getTiePoint(plush);
      const d = distance(point, tiePoint);
      if (d <= KNOT_HIT_RADIUS && (!bestKnot || d < bestKnot.distance)) {
        bestKnot = { type: 'knot', plushId: plush.id, point: tiePoint, distance: d };
      }
    }
    if (bestKnot) return bestKnot;

    let bestLoose = null;
    for (const plush of this.plushies) {
      if (plush.tiedTo || !plush.looseEnd) continue;
      const d = distance(point, plush.looseEnd);
      if (d <= LOOSE_HIT_RADIUS && (!bestLoose || d < bestLoose.distance)) {
        bestLoose = { type: 'looseEnd', plushId: plush.id, point: plush.looseEnd, distance: d };
      }
    }
    if (bestLoose) return bestLoose;

    let bestBody = null;
    for (const plush of this.plushies) {
      if (plush.unraveled) continue;
      const body = this.getBodyGeometry(plush);
      const d = distance(point, body);
      if (d <= body.radius + 12 && (!bestBody || d < bestBody.distance)) {
        bestBody = { type: 'body', plushId: plush.id, point: body, distance: d };
      }
    }
    return bestBody;
  }

  startPointer(point) {
    if (this.status !== 'playing') return { started: false, events: [] };
    this.blockedHint = null;
    const hit = this.hitTest(point);
    if (!hit) return { started: false, events: [] };

    if (hit.type === 'knot') {
      this.interaction = {
        type: 'knot',
        plushId: hit.plushId,
        startPoint: copyPoint(point),
        tiePoint: copyPoint(hit.point)
      };
      return { started: true, events: ['tap'] };
    }

    if (hit.type === 'looseEnd') {
      const plush = this.getPlush(hit.plushId);
      plush.looseEnd = copyPoint(point);
      this.interaction = { type: 'looseEnd', plushId: plush.id };
      return { started: true, events: ['tap'] };
    }

    const plush = this.getPlush(hit.plushId);
    if (!plush.tiedTo) {
      this.blockedHint = this.level.introHint;
      return { started: false, events: [] };
    }
    if (!this.getTargetForPlush(plush.id)) {
      this.blockedHint = this.level.helperHint || '把线头系到需要拉动的线圈上';
      return { started: false, events: [] };
    }
    this.interaction = {
      type: 'body',
      plushId: plush.id,
      startPoint: copyPoint(point),
      startPull: plush.pull
    };
    return { started: true, events: ['tap'] };
  }

  movePointer(point) {
    if (this.status !== 'playing' || !this.interaction) return { events: [] };
    const interaction = this.interaction;
    const plush = this.getPlush(interaction.plushId);

    if (interaction.type === 'looseEnd') {
      plush.looseEnd = copyPoint(point);
      const wrapped = this.addPegIfNear(plush, point);
      return { events: wrapped ? ['wrap'] : [] };
    }

    if (interaction.type === 'knot') {
      if (distance(point, interaction.startPoint) > UNTIE_DISTANCE) {
        const completed = this.untie(plush.id, point);
        this.interaction = null;
        return { events: completed ? ['untie', 'success'] : ['untie'] };
      }
      return { events: [] };
    }

    const delta = { x: point.x - interaction.startPoint.x, y: point.y - interaction.startPoint.y };
    const axis = pullAxisVector(plush);
    const projected = delta.x * axis.x + delta.y * axis.y;
    const nextPull = clamp(
      interaction.startPull + projected,
      0,
      plush.maxPull * PULL_OVERDRAG
    );
    plush.pull = nextPull;

    if (nextPull > plush.maxPull + 0.001) {
      this.fail(plush);
      return { events: ['fail'] };
    }

    const newlyLatched = this.recomputeTargets();
    const events = ['pull'];
    if (newlyLatched.length) events.push('latch');
    if (this.checkGoal()) {
      this.complete();
      events.push('success');
    }
    return { events };
  }

  endPointer(point) {
    if (!this.interaction) return { events: [] };
    const interaction = this.interaction;
    this.interaction = null;
    if (this.status !== 'playing') return { events: [] };

    if (interaction.type === 'looseEnd') {
      const result = this.tryTie(interaction.plushId, point);
      return { events: result.tied ? ['tie'] : [] };
    }
    return { events: [] };
  }

  cancelPointer() {
    this.interaction = null;
  }

  pegIsFull(pegId, excludePlushId) {
    const peg = this.getPeg(pegId);
    const capacity = peg?.capacity ?? Infinity;
    const users = this.plushies.filter(
      (plush) => plush.id !== excludePlushId && plush.tiedTo && plush.route.includes(pegId)
    ).length;
    return users >= capacity;
  }

  tryTie(plushId, point) {
    const plush = this.getPlush(plushId);
    if (plush.tiedTo) return { tied: false, reason: 'already-tied' };

    const candidates = [];
    for (const target of this.targets) {
      const loop = this.getTargetGeometry(target);
      const d = distance(point, loop);
      if (d <= TIE_RADIUS) {
        candidates.push({ type: 'target', id: target.id, target, distance: d });
      }
    }
    for (const other of this.plushies) {
      if (other.id === plush.id) continue;
      const loop = this.getBodyGeometry(other).loop;
      const d = distance(point, loop);
      if (d <= TIE_RADIUS) {
        candidates.push({ type: 'plush', id: other.id, other, distance: d });
      }
    }
    candidates.sort((a, b) => a.distance - b.distance);
    const candidate = candidates[0];
    if (!candidate) {
      plush.looseEnd = copyPoint(point);
      return { tied: false, reason: 'none' };
    }

    const fullPeg = plush.route.find((pegId) => this.pegIsFull(pegId, plush.id));
    if (fullPeg) {
      plush.looseEnd = copyPoint(point);
      this.blockedHint = this.level.pegFullHint || '这颗钉子一次只能挂一根线，先解开第一根';
      return { tied: false, reason: 'peg-full' };
    }

    if (candidate.type === 'target') {
      const missingPeg = candidate.target.requiredPegs.find((pegId) => !plush.route.includes(pegId));
      if (missingPeg) {
        plush.looseEnd = copyPoint(point);
        this.blockedHint = this.level.blockedHint || '先绕过钉子';
        return { tied: false, reason: 'blocked' };
      }
      if (candidate.target.blockedBy && !this.isGateOpen(candidate.target.blockedBy)) {
        plush.looseEnd = copyPoint(point);
        this.blockedHint = candidate.target.blockedHint || '闸门还关着';
        return { tied: false, reason: 'gate' };
      }
      plush.tiedTo = { type: 'target', id: candidate.target.id };
      plush.looseEnd = null;
      this.blockedHint = null;
      if (!candidate.target.tiedBy.includes(plush.id)) {
        candidate.target.tiedBy.push(plush.id);
      }
      this.recomputeTargets();
      return { tied: true, type: 'target', id: candidate.target.id };
    }

    if (this.wouldCreateCycle(plush.id, candidate.other.id)) {
      plush.looseEnd = copyPoint(point);
      this.blockedHint = '这样会打成死结，换个方向';
      return { tied: false, reason: 'cycle' };
    }
    plush.tiedTo = { type: 'plush', id: candidate.other.id };
    plush.looseEnd = null;
    this.blockedHint = null;
    this.recomputeTargets();
    return { tied: true, type: 'plush', id: candidate.other.id };
  }

  wouldCreateCycle(fromId, toId) {
    let current = this.getPlush(toId);
    const visited = new Set();
    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      if (current.id === fromId) return true;
      if (!current.tiedTo || current.tiedTo.type !== 'plush') return false;
      current = this.getPlush(current.tiedTo.id);
    }
    return true;
  }

  untie(plushId, pointer) {
    const plush = this.getPlush(plushId);
    if (!plush.tiedTo) return false;
    if (plush.tiedTo.type === 'target') {
      const target = this.getTarget(plush.tiedTo.id);
      target.tiedBy = target.tiedBy.filter((id) => id !== plush.id);
    }
    plush.tiedTo = null;
    plush.route = [];
    plush.pull = 0;
    plush.looseEnd = copyPoint(pointer);
    this.blockedHint = null;
    this.recomputeTargets();
    if (this.checkGoal()) {
      this.complete();
      return true;
    }
    return false;
  }

  fail(plush) {
    plush.unraveled = true;
    this.status = 'failed';
    this.failedPlushId = plush.id;
    this.interaction = null;
  }

  complete() {
    this.status = 'success';
    this.interaction = null;
  }

  getHint() {
    if (this.status === 'failed') return this.level.failHint;
    if (this.status === 'success') return this.level.successHint;
    if (this.interaction?.type === 'looseEnd') {
      if (this.level.dragLooseHint) return this.level.dragLooseHint;
      return this.pegs.length
        ? '线头经过钉子会自动绕线，松手系在发光的线圈上'
        : '松手把线头系在发光的线圈上';
    }
    if (this.interaction?.type === 'knot') return '按住线结，向外拖远一点就解开了';
    if (this.blockedHint) return this.blockedHint;

    if (this.goal.type === 'latchAll') return this.getLatchAllHint();
    if (this.goal.type === 'latchAllAndUntie') return this.getMusicHint();
    return this.getReachHint();
  }

  getReachHint() {
    const target =
      this.targets.find((item) => !item.latched && item.progress < 1) || this.targets[0];
    const contributors = this.getContributors(target.id);
    if (contributors.length === 0) {
      if (target.blockedBy && !this.isGateOpen(target.blockedBy)) {
        return target.blockedHint || this.level.helperHint || '闸门还关着';
      }
      const anyTied = this.plushies.some((plush) => plush.tiedTo);
      const hasFreePlush = this.plushies.some((plush) => !plush.tiedTo);
      if (anyTied && (!target.introHint || !hasFreePlush)) {
        return this.level.helperHint || '把线头系到需要拉动的线圈上';
      }
      return target.introHint || this.level.introHint;
    }
    const capacity = contributors.reduce((sum, plush) => sum + plush.maxPull, 0);
    if (capacity < target.required && this.plushies.some((plush) => !plush.tiedTo)) {
      return this.level.needMoreHint || '一只不够长：把另一只也系上，轮流拉';
    }
    if (target.progress > 0) return this.level.pullHint;
    return this.level.tiedHint;
  }

  getLatchAllHint() {
    const pending = this.targets.filter((target) => !target.latched);
    if (pending.length === 0) return this.level.successHint;
    const available = pending.filter(
      (target) => !target.blockedBy || this.isGateOpen(target.blockedBy)
    );
    const target = available[0] || pending[0];
    if (target.blockedBy && !this.isGateOpen(target.blockedBy)) {
      return target.blockedHint || this.level.blockedHint;
    }
    const contributors = this.getContributors(target.id);
    if (contributors.length > 0) {
      if (target.progress > 0) return target.pullHint || this.level.pullHint;
      return target.tiedHint || this.level.tiedHint;
    }
    const blockedPeg = (target.requiredPegs || []).find((pegId) => this.pegIsFull(pegId, null));
    if (blockedPeg) {
      return target.pegBlockedHint || this.level.pegBlockedHint || this.level.pegFullHint;
    }
    return target.introHint || this.level.introHint;
  }

  getMusicHint() {
    const target = this.targets[0];
    const total = this.plushies.length;
    if (!target.latched) {
      const tiedCount = this.getContributors(target.id).length;
      if (tiedCount < total) {
        if (tiedCount === 0) return target.introHint || this.level.introHint;
        const missing = total - tiedCount;
        const rest = missing === 1 ? '最后一只' : '另外两只';
        return `已系好 ${tiedCount}/${total} 只：把${rest}的线头也系到音乐盒上`;
      }
      if (target.progress > 0.001) {
        const remaining = Math.max(0, Math.ceil(target.required - target.pullSum));
        return `还差 ${remaining} 拉伸量：换一只继续向箭头拉，别拉过头`;
      }
      return this.level.tiedHint;
    }
    const stillTied = this.plushies.filter((plush) => plush.tiedTo).length;
    if (stillTied > 0) {
      return `发条锁定啦！按住线结向外拖，解开 ${stillTied} 根`;
    }
    return this.level.successHint;
  }

  getHandles() {
    const looseEnds = [];
    const knots = [];
    const bodies = [];
    const plushLoops = [];
    for (const plush of this.plushies) {
      const body = this.getBodyGeometry(plush);
      bodies.push({
        plushId: plush.id,
        x: body.x,
        y: body.y,
        radius: body.radius,
        axisX: body.axis.x,
        axisY: body.axis.y,
        scale: plush.scale,
        tied: Boolean(plush.tiedTo),
        canPull: Boolean(this.getTargetForPlush(plush.id)),
        unraveled: plush.unraveled
      });
      plushLoops.push({ plushId: plush.id, x: body.loop.x, y: body.loop.y });
      if (!plush.tiedTo && plush.looseEnd) {
        looseEnds.push({ plushId: plush.id, x: plush.looseEnd.x, y: plush.looseEnd.y });
      }
      if (plush.tiedTo) {
        const tiePoint = this.getTiePoint(plush);
        knots.push({
          plushId: plush.id,
          x: tiePoint.x,
          y: tiePoint.y,
          tieType: plush.tiedTo.type,
          tieId: plush.tiedTo.id
        });
      }
    }

    const targetLoops = this.targets.map((target) => {
      const geometry = this.getTargetGeometry(target);
      return {
        id: target.id,
        type: target.type,
        x: geometry.x,
        y: geometry.y,
        progress: geometry.progress,
        latched: target.latched,
        blocked: Boolean(target.blockedBy && !this.isGateOpen(target.blockedBy))
      };
    });

    const pegs = this.pegs.map((peg) => ({
      id: peg.id,
      x: peg.x,
      y: peg.y,
      active: this.plushies.some((plush) => plush.route.includes(peg.id)),
      full: this.pegIsFull(peg.id, null)
    }));

    return { looseEnds, knots, bodies, plushLoops, pegs, targetLoops };
  }

  getSnapshot() {
    const plushies = this.plushies.map((plush) => {
      const body = this.getBodyGeometry(plush);
      const tiePoint = this.getTiePoint(plush);
      return {
        id: plush.id,
        name: plush.name,
        color: plush.color,
        species: plush.species,
        scale: plush.scale,
        x: plush.x,
        baseY: plush.baseY,
        bodyX: body.x,
        bodyY: body.y,
        radius: body.radius,
        stretch: body.stretch,
        pull: plush.pull,
        maxPull: plush.maxPull,
        tiedTo: plush.tiedTo ? { ...plush.tiedTo } : null,
        route: [...plush.route],
        looseEnd: plush.looseEnd ? copyPoint(plush.looseEnd) : null,
        tiePoint: tiePoint ? copyPoint(tiePoint) : null,
        loop: copyPoint(body.loop),
        unraveled: plush.unraveled
      };
    });

    const targets = this.targets.map((target) => {
      const geometry = this.getTargetGeometry(target);
      return {
        id: target.id,
        type: target.type,
        variant: target.variant || null,
        name: target.name,
        x: geometry.x,
        y: geometry.y,
        startX: target.startX,
        loopY: target.loopY,
        required: target.required,
        maxTravel: target.maxTravel,
        gearRatio: target.gearRatio,
        requiredPegs: [...target.requiredPegs],
        blockedBy: target.blockedBy || null,
        blocked: Boolean(target.blockedBy && !this.isGateOpen(target.blockedBy)),
        pullSum: geometry.pullSum,
        travel: geometry.travel,
        progress: geometry.progress,
        latched: target.latched,
        tiedBy: [...target.tiedBy]
      };
    });

    return {
      levelIndex: this.levelIndex,
      levelId: this.level.id,
      title: this.level.title,
      goalType: this.goal.type,
      status: this.status,
      failedPlushId: this.failedPlushId,
      hint: this.getHint(),
      interaction: this.interaction ? { ...this.interaction } : null,
      plushies,
      pegs: this.pegs.map((peg) => ({
        ...peg,
        active: this.plushies.some((plush) => plush.route.includes(peg.id)),
        full: this.pegIsFull(peg.id, null)
      })),
      targets,
      gates: this.gates.map((gate) => ({ ...gate, open: this.isGateOpen(gate.id) })),
      barrier: this.level.barrier ? { ...this.level.barrier } : null
    };
  }
}
