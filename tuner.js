// 音階名の配列定義
const noteNames = ['C', 'Cis', 'D', 'Es', 'E', 'F', 'Ges', 'G', 'As', 'A', 'B', 'H'];

// DOM要素
const baseHzSpan = document.getElementById('base-hz');
const noteImage = document.getElementById('note-image');
const meterPointer = document.getElementById('meter-pointer');
const centsValueSpan = document.getElementById('cents-value');
const startBtn = document.getElementById('start-btn');

// 状態変数
let baseA = 442; // 初期値A=442Hz
let audioContext;
let analyser;
let isTuning = false;

// A=442Hzの操作
document.getElementById('hz-up').addEventListener('click', () => {
    baseA++;
    baseHzSpan.textContent = baseA;
});
document.getElementById('hz-down').addEventListener('click', () => {
    baseA--;
    baseHzSpan.textContent = baseA;
});

// マイク入力の開始
startBtn.addEventListener('click', async () => {
    if (isTuning) return;
    
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
        analyser = audioContext.createAnalyser();
        analyser.fftSize = 2048;
        
        const source = audioContext.createMediaStreamSource(stream);
        source.connect(analyser);
        
        isTuning = true;
        startBtn.style.display = 'none';
        updatePitch();
    } catch (err) {
        alert('マイクのアクセスが拒否されたか、エラーが発生しました。');
    }
});

// ピッチ検出アルゴリズム（自己相関関数）
function autoCorrelate(buf, sampleRate) {
    let SIZE = buf.length;
    let rms = 0;

    for (let i = 0; i < SIZE; i++) {
        let val = buf[i];
        rms += val * val;
    }
    rms = Math.sqrt(rms / SIZE);
    if (rms < 0.004) return -1; // 音が小さすぎる場合

    let r1 = 0, r2 = SIZE - 1, thres = 0.2;
    for (let i = 0; i < SIZE / 2; i++)
        if (Math.abs(buf[i]) < thres) { r1 = i; break; }
    for (let i = 1; i < SIZE / 2; i++)
        if (Math.abs(buf[SIZE - i]) < thres) { r2 = SIZE - i; break; }

    buf = buf.slice(r1, r2);
    SIZE = buf.length;

    let c = new Array(SIZE).fill(0);
    for (let i = 0; i < SIZE; i++)
        for (let j = 0; j < SIZE - i; j++)
            c[i] = c[i] + buf[j] * buf[j + i];

    let d = 0; while (c[d] > c[d + 1]) d++;
    let maxval = -1, maxpos = -1;
    for (let i = d; i < SIZE; i++) {
        if (c[i] > maxval) {
            maxval = c[i];
            maxpos = i;
        }
    }
    let T0 = maxpos;
    let x1 = c[T0 - 1], x2 = c[T0], x3 = c[T0 + 1];
    let a = (x1 + x3 - 2 * x2) / 2;
    let b = (x3 - x1) / 2;
    if (a) T0 = T0 - b / (2 * a);

    return sampleRate / T0;
}

// 周波数からMIDIノート番号を計算
function noteFromPitch(frequency) {
    const noteNum = 12 * (Math.log(frequency / baseA) / Math.log(2));
    return Math.round(noteNum) + 69; // A4はMIDIノート番号69
}

// 基準周波数から特定のノートの正確な周波数を計算
function frequencyFromNoteNumber(note) {
    return baseA * Math.pow(2, (note - 69) / 12);
}

// ピッチのズレ（セント）を計算
function centsOffFromPitch(frequency, note) {
    return Math.floor(1200 * Math.log(frequency / frequencyFromNoteNumber(note)) / Math.log(2));
}

// UIの更新ループ
function updatePitch() {
    const buffer = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(buffer);
    const ac = autoCorrelate(buffer, audioContext.sampleRate);

    if (ac !== -1) {
        let pitch = ac;
        let note = noteFromPitch(pitch);
        let noteName = noteNames[note % 12];
        let cents = centsOffFromPitch(pitch, note);

        // 画像の切り替え（imgフォルダ内の画像を参照）
        noteImage.src = `img/${noteName}.png`;
        noteImage.alt = noteName;

        // メーターの更新 (-50 cent 〜 +50 cent をメーターの 0% 〜 100% にマッピング)
        let meterPosition = (cents + 50); 
        // 範囲外に出ないよう制限
        meterPosition = Math.max(0, Math.min(100, meterPosition));
        meterPointer.style.left = `${meterPosition}%`;
        
        // ズレの数値を表示
        centsValueSpan.textContent = cents > 0 ? `+${cents}` : cents;

        // 正確なピッチ（±5セント以内）ならメーターを緑、それ以外は赤やオレンジにするなどの視覚効果
        if (Math.abs(cents) <= 5) {
            meterPointer.style.backgroundColor = '#4CAF50'; // 緑
        } else {
            meterPointer.style.backgroundColor = '#FF5252'; // 赤
        }
    }

    if (!window.requestAnimationFrame) {
        window.requestAnimationFrame = window.webkitRequestAnimationFrame;
    }
    window.requestAnimationFrame(updatePitch);

}
