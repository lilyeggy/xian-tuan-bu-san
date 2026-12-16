export const LOGICAL_WIDTH = 390;
export const LOGICAL_HEIGHT = 650;

export const LEVELS = [
  {
    id: 'level-1',
    title: '先系一下',
    goalText: '把饼干盒拉到位',
    successTitle: '饼干盒打开啦',
    successMessage: '线头系住拉杆，绒绒身体就能把机关拉到位。',
    introHint: '拖动发光的线头，系到右边的线圈上',
    tiedHint: '抓住绒绒身体，向箭头方向拉',
    pullHint: '再拉一点，别拉过头',
    blockedHint: '线被挡住了，先绕过钉子',
    failHint: '拉过头了，绒绒散架了',
    successHint: '机关到位！',
    plushies: [
      {
        id: 'p1',
        name: '团团',
        color: 'lavender',
        species: 'bunny',
        x: 155,
        baseY: 505,
        restY: 455,
        maxPull: 85,
        pullAxis: [-1, -0.18],
        looseOffset: { x: 82, y: 20 }
      }
    ],
    pegs: [],
    targets: [
      {
        id: 'box',
        type: 'cookieBox',
        name: '饼干盒',
        startX: 315,
        loopY: 395,
        required: 70,
        maxTravel: 80,
        requiredPegs: []
      }
    ],
    barrier: null,
    gates: []
  },
  {
    id: 'level-2',
    title: '钉子会拐弯',
    goalText: '绕过挡板，拉响铃铛',
    successTitle: '铃铛响啦',
    successMessage: '线绕过钉子后改变了方向，才越过了挡板。',
    introHint: '线被挡板挡住了——先绕过上面的钉子',
    tiedHint: '抓住绒绒身体，向箭头方向拉',
    pullHint: '再拉一点，铃铛快响了',
    blockedHint: '直接系会被挡住，先绕到上面的钉子',
    failHint: '拉过头了，绒绒散架了',
    successHint: '铃铛响啦！',
    plushies: [
      {
        id: 'p1',
        name: '豆豆',
        color: 'peach',
        species: 'bear',
        x: 115,
        baseY: 505,
        restY: 455,
        maxPull: 85,
        pullAxis: [-1, -0.18],
        looseOffset: { x: 1, y: -68 }
      }
    ],
    pegs: [{ id: 'top', name: '钉子', x: 205, y: 235 }],
    targets: [
      {
        id: 'bell',
        type: 'bell',
        variant: 'stand',
        name: '铃铛',
        startX: 315,
        loopY: 395,
        required: 75,
        maxTravel: 85,
        requiredPegs: ['top']
      }
    ],
    barrier: { x: 185, y: 300, w: 40, h: 205 },
    gates: []
  },
  {
    id: 'level-3',
    title: '两只一起够',
    goalText: '两只一起把玩具车拉到位',
    successTitle: '玩具车到站啦',
    successMessage: '一只不够长时，两只绒绒可以一起分担拉伸量。',
    introHint: '一只绒绒不够长——把两只的线头都系到车上，再轮流拉',
    helperHint: '系好一只了！再把另一只的线头也系到车上',
    tiedHint: '轮流抓住两只绒绒向箭头方向拉，拉伸量会加在一起',
    pullHint: '换一只继续向箭头拉，别让任何一只散架',
    needMoreHint: '一只不够长：把另一只也系到车上，轮流拉',
    blockedHint: '这里不需要绕钉子，直接把线头系到线圈上',
    failHint: '拉过头了，绒绒散架了',
    successHint: '玩具车到站啦！',
    plushies: [
      {
        id: 'p1',
        name: '薄荷',
        color: 'mint',
        species: 'cat',
        x: 75,
        baseY: 505,
        restY: 455,
        maxPull: 55,
        pullAxis: [-1, -0.18],
        looseOffset: { x: 13, y: -68 }
      },
      {
        id: 'p2',
        name: '蜜桃',
        color: 'peach',
        species: 'bunny',
        x: 185,
        baseY: 505,
        restY: 455,
        maxPull: 55,
        pullAxis: [-1, -0.18],
        looseOffset: { x: 62, y: 22 }
      }
    ],
    pegs: [],
    targets: [
      {
        id: 'cart',
        type: 'cart',
        name: '玩具车',
        startX: 338,
        loopY: 450,
        required: 95,
        maxTravel: 100,
        requiredPegs: []
      }
    ],
    barrier: null,
    gates: []
  },
  {
    id: 'level-4',
    title: '一颗钉子一根线',
    goalText: '先拉响铃铛开闸门，再拉开抽屉',
    goal: { type: 'latchAll' },
    successTitle: '铃响门开',
    successMessage: '一颗钉子一次只能挂一根线：先拉响铃铛，解开第一根线，再用另一只去拉抽屉。',
    introHint: '第一步：拖一只绒绒的线头，经过钉子，系到上面的铃铛',
    helperHint: '把线头系到需要拉动的线圈上',
    tiedHint: '抓住系好的绒绒，向箭头方向拉，把铃铛拉响',
    pullHint: '继续向箭头方向拉，铃铛快响了',
    blockedHint: '挡板挡住了：线头要先经过上面的钉子',
    pegFullHint: '钉子上有线了：先拖开线结，空出钉子才能系新线',
    pegBlockedHint: '铃铛响了，闸门开了！先拖开第一根线的线结，把钉子空出来',
    failHint: '拉过头了，绒绒散架了',
    successHint: '铃响门开！',
    plushies: [
      {
        id: 'p1',
        name: '奶糖',
        color: 'lavender',
        species: 'bear',
        scale: 0.8,
        x: 70,
        baseY: 505,
        restY: 465,
        maxPull: 85,
        pullAxis: [-0.6, -0.8],
        looseOffset: { x: 34, y: -70 }
      },
      {
        id: 'p2',
        name: '蜜柑',
        color: 'peach',
        species: 'cat',
        scale: 0.8,
        x: 150,
        baseY: 505,
        restY: 465,
        maxPull: 85,
        pullAxis: [-0.6, -0.8],
        looseOffset: { x: 26, y: -79 }
      }
    ],
    pegs: [{ id: 'peg', name: '钉子', x: 190, y: 185, capacity: 1 }],
    targets: [
      {
        id: 'bell',
        type: 'bell',
        variant: 'wall',
        name: '铃铛',
        startX: 300,
        loopY: 300,
        required: 75,
        maxTravel: 40,
        gearRatio: 0.5,
        requiredPegs: ['peg'],
        latch: true,
        introHint: '第一步：拖一只绒绒的线头，经过钉子，系到上面的铃铛',
        tiedHint: '抓住系好的绒绒，向箭头方向拉，把铃铛拉响',
        pullHint: '继续向箭头方向拉，铃铛快响了'
      },
      {
        id: 'drawer',
        type: 'drawer',
        name: '抽屉',
        startX: 318,
        loopY: 462,
        required: 75,
        maxTravel: 38,
        gearRatio: 0.5,
        requiredPegs: ['peg'],
        latch: true,
        blockedBy: 'gate',
        blockedHint: '抽屉被闸门挡住了：先拉响上面的铃铛，闸门才会开',
        pegBlockedHint: '闸门开了！先拖开第一根线的线结，把钉子空出来',
        introHint: '钉子空出来了：用另一只经过钉子，系到下面的抽屉',
        tiedHint: '抓住系在抽屉上的那只绒绒，向箭头方向拉，把抽屉拉开',
        pullHint: '继续向箭头方向拉，抽屉快拉开了'
      }
    ],
    barrier: { x: 210, y: 300, w: 26, h: 205 },
    gates: [{ id: 'gate', opensWhen: 'bell', x: 252, y: 428, w: 124, h: 78 }]
  },
  {
    id: 'level-5',
    title: '音乐盒不散架',
    goalText: '三只把发条拉满，再解开全部三根线',
    goal: { type: 'latchAllAndUntie' },
    successTitle: '音乐盒响起来啦',
    successMessage: '三只轮流拉，拉伸量会加在一起；发条拉满后自动锁定，再解开三根线也不会回弹。',
    introHint: '第一步：把三只绒绒的线头都系到音乐盒上',
    helperHint: '把线头系到音乐盒的线圈上',
    tiedHint: '三只都系好了：轮流拉每只绒绒，拉伸量会加在一起',
    pullHint: '换一只继续向箭头拉，别让任何一只拉过头',
    needMoreHint: '把另外两只也系上，轮流拉',
    blockedHint: '直接把线头拖到音乐盒的线圈上就行',
    failHint: '拉过头了，绒绒散架了',
    successHint: '音乐盒响啦！',
    plushies: [
      {
        id: 'p1',
        name: '薄荷',
        color: 'mint',
        species: 'bunny',
        scale: 0.74,
        x: 70,
        baseY: 505,
        restY: 468,
        maxPull: 55,
        pullAxis: [-0.75, -0.66],
        looseOffset: { x: 23, y: -90 }
      },
      {
        id: 'p2',
        name: '蜜桃',
        color: 'peach',
        species: 'bear',
        scale: 0.74,
        x: 160,
        baseY: 505,
        restY: 468,
        maxPull: 50,
        pullAxis: [-0.75, -0.66],
        looseOffset: { x: 23, y: -90 }
      },
      {
        id: 'p3',
        name: '芋泥',
        color: 'lavender',
        species: 'cat',
        scale: 0.74,
        x: 250,
        baseY: 505,
        restY: 468,
        maxPull: 45,
        pullAxis: [-0.75, -0.66],
        looseOffset: { x: 23, y: -90 }
      }
    ],
    pegs: [],
    targets: [
      {
        id: 'music',
        type: 'musicBox',
        name: '音乐盒',
        startX: 345,
        loopY: 430,
        required: 125,
        maxTravel: 64,
        gearRatio: 0.512,
        requiredPegs: [],
        latch: true,
        introHint: '第一步：把三只绒绒的线头都系到音乐盒上'
      }
    ],
    barrier: null,
    gates: []
  }
];
