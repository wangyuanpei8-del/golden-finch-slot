// 返还率估算放到后台线程，升级面板滑动时不受影响
import { estimate } from './math.js';
onmessage = e => { const { id, lv, skin } = e.data; postMessage({ id, rtp: estimate(lv, skin, 400000).rtp }); };
