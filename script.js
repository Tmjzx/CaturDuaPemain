// Representasi teks unicode pahlawan-pahlawan papan catur
const pieceSymbols = {
    'p': '♟', // Pion
    'n': '♞', // Kuda
    'b': '♝', // Gajah
    'r': '♜', // Benteng
    'q': '♛', // Ratu
    'k': '♚'  // Raja
};

// Inisialisasi logika dari object library chess.js
const game = new Chess();
const boardEl = document.getElementById('board');
const wrapperEl = document.getElementById('game-wrapper');
const autoRotateCb = document.getElementById('auto-rotate');
const resetBtn = document.getElementById('reset-btn');
const promotionModal = document.getElementById('promotion-modal');
const promotionOptions = document.getElementById('promotion-options');

// Audio elements
const soundMove = document.getElementById('sound-move');
const soundCapture = document.getElementById('sound-capture');
const soundCheck = document.getElementById('sound-check');
const soundGameOver = document.getElementById('sound-gameover');
const soundFlip = document.getElementById('sound-flip');

// Status lokal
let selectedSquare = null;
let possibleMoves = [];
let pendingPromotionMove = null;
let lastMove = null;

// Menggambar 64 kotak dari a1 sampai h8
function createBoard() {
    boardEl.innerHTML = '';
    // Di chess, baris adalah Rank (8 ke 1), kolom adalah File (a ke h)
    for (let r = 8; r >= 1; r--) {
        for (let c = 0; c < 8; c++) {
            const file = String.fromCharCode('a'.charCodeAt(0) + c);
            const squareId = file + r;
            
            const squareEl = document.createElement('div');
            // Penentuan warna dasar pola papan catur
            squareEl.className = `square ${(r + c) % 2 === 1 ? 'light' : 'dark'}`;
            squareEl.dataset.square = squareId;
            
            // Tangkap klik
            squareEl.addEventListener('click', () => handleSquareClick(squareId));
            boardEl.appendChild(squareEl);
        }
    }
}

// Diperbarui setiap habis bidak disentuh / berjalan
function updateBoard() {
    // 1. Bersihkan papan dan style sementara
    document.querySelectorAll('.square').forEach(sq => {
        sq.innerHTML = '';
        sq.classList.remove('selected', 'possible-move', 'possible-capture', 'last-move');
    });

    // 2. Beri indikator di posisi pergerakan terakhir
    if (lastMove) {
        document.querySelector(`[data-square="${lastMove.from}"]`).classList.add('last-move');
        document.querySelector(`[data-square="${lastMove.to}"]`).classList.add('last-move');
    }

    // 3. Masukkan seluruh bidak dari memory game
    const board = game.board(); // mengembalikan 2D array [baris][kolom]
    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            const piece = board[r][c];
            if (piece) {
                // Konversi dari indeks ke format e4, d5, dst.. (chess.js rule)
                const file = String.fromCharCode('a'.charCodeAt(0) + c);
                const rank = 8 - r;
                const squareId = file + rank;
                
                const sqEl = document.querySelector(`[data-square="${squareId}"]`);
                const pieceEl = document.createElement('div');
                pieceEl.className = `piece ${piece.color}`;
                pieceEl.textContent = pieceSymbols[piece.type];
                sqEl.appendChild(pieceEl);
            }
        }
    }

    updateStatus();
    checkRotation();
}

// Mengecek rotasi otomatis berdasarkan giliran hitam 
function checkRotation() {
    if (autoRotateCb.checked) {
        if (game.turn() === 'b') {
            if (!wrapperEl.classList.contains('rotated')) soundFlip.play().catch(e => {}); // Play sound if wasn't rotated
            wrapperEl.classList.add('rotated');
        } else {
            if (wrapperEl.classList.contains('rotated')) soundFlip.play().catch(e => {}); // Play sound if was rotated
            wrapperEl.classList.remove('rotated');
        }
    } else {
        if (wrapperEl.classList.contains('rotated')) soundFlip.play().catch(e => {});
        wrapperEl.classList.remove('rotated');
    }
}

function handleSquareClick(squareId) {
    if (game.game_over()) return;

    // Cek apakah yang di klik adalah kotak tujuan pemindahan yang tervalidasi
    const moveOptions = possibleMoves.filter(m => m.to === squareId);
    
    // Jika itu gerakan valid
    if (moveOptions.length > 0) {
        // Cek apakah ada langkah pion mencapai rank maksimal ('p'romotion)
        const isPromotion = moveOptions.some(m => m.flags.includes('p'));
        
        if (isPromotion) {
            // Tuntun pemain ke modal pilihan bidak promosi
            pendingPromotionMove = { from: selectedSquare, to: squareId };
            showPromotionModal();
            return;
        }

        makeMove({
            from: selectedSquare,
            to: squareId,
            promotion: 'q' // Fallback (tidak dianggap kalau bukan promosi)
        });
        return;
    }

    // Jika itu adalah bidak yang dipilih
    const piece = game.get(squareId);
    if (piece && piece.color === game.turn()) {
        selectedSquare = squareId;
        // Minta chess.js mengeluarkan validasi semua list gerakan bidak yang disentuh
        possibleMoves = game.moves({ square: squareId, verbose: true });
        
        // Membersihkan yang ada sebelumnya
        document.querySelectorAll('.square').forEach(sq => {
            sq.classList.remove('selected', 'possible-move', 'possible-capture');
        });
        
        // Sorot posisi bidak yang diputar
        document.querySelector(`[data-square="${squareId}"]`).classList.add('selected');
        
        // Memunculkan jejak bantuan pijakan bidak
        possibleMoves.forEach(m => {
            const targetSq = document.querySelector(`[data-square="${m.to}"]`);
            if (game.get(m.to)) {
                targetSq.classList.add('possible-capture'); // Jika memakan musuh
            } else if (m.flags.includes('e')) {
                // En passant capture spesifik memakan tetapi di file kosong!
                targetSq.classList.add('possible-capture');
            } else {
                targetSq.classList.add('possible-move'); // Jika jalan semata
            }
        });
    } else {
        // Jika membatal pilihan / klik musuh
        selectedSquare = null;
        possibleMoves = [];
        document.querySelectorAll('.square').forEach(sq => {
            sq.classList.remove('selected', 'possible-move', 'possible-capture');
        });
    }
}

function makeMove(moveObj) {
    const isCapture = game.get(moveObj.to) !== null || (game.get(moveObj.from) && game.get(moveObj.from).type === 'p' && moveObj.from[0] !== moveObj.to[0]); // Check pawn diagonal capture for en-passant

    const move = game.move(moveObj);
    if (move) {
        lastMove = move;

        // Play sound effects for move or capture
        if (game.game_over()) {
            soundGameOver.play().catch(e => {});
        } else if (game.in_check()) {
            soundCheck.play().catch(e => {});
        } else if (move.captured || move.flags.includes('e')) {
            soundCapture.play().catch(e => {});
        } else {
            soundMove.play().catch(e => {});
        }
    }
    selectedSquare = null;
    possibleMoves = [];
    updateBoard();
}

function showPromotionModal() {
    promotionOptions.innerHTML = '';
    const color = game.turn();
    const pieces = ['q', 'r', 'b', 'n']; // Ratu, Benteng, Gajah, Kuda
    
    pieces.forEach(p => {
        const el = document.createElement('div');
        el.className = `promo-piece piece ${color}`;
        el.textContent = pieceSymbols[p];
        el.addEventListener('click', () => {
            promotionModal.classList.remove('show');
            makeMove({
                ...pendingPromotionMove,
                promotion: p
            });
            pendingPromotionMove = null;
        });
        promotionOptions.appendChild(el);
    });
    
    promotionModal.classList.add('show');
}

function updateStatus() {
    const whiteInfo = document.getElementById('white-info');
    const blackInfo = document.getElementById('black-info');
    
    let statusText = '';
    
    // Status Permainan Finish
    if (game.game_over()) {
        if (game.in_checkmate()) {
            const winner = game.turn() === 'w' ? 'Hitam' : 'Putih';
            statusText = `SKAKMAT! ${winner} Menang 🎉`;
            whiteInfo.querySelector('.status').textContent = statusText;
            blackInfo.querySelector('.status').textContent = statusText;
        } else {
            statusText = 'Permainan Seri!';
            whiteInfo.querySelector('.status').textContent = statusText;
            blackInfo.querySelector('.status').textContent = statusText;
        }
        whiteInfo.classList.remove('active');
        blackInfo.classList.remove('active');
        return;
    }

    // Status Skak
    const inCheck = game.in_check() ? " 🔥 SKAK!" : "";
    
    // Rubah Visual Penanda Giliran
    if (game.turn() === 'w') {
        whiteInfo.classList.add('active');
        whiteInfo.querySelector('.status').textContent = 'Giliran Kamu' + inCheck;
        
        blackInfo.classList.remove('active');
        blackInfo.querySelector('.status').textContent = 'Menunggu...';
    } else {
        blackInfo.classList.add('active');
        blackInfo.querySelector('.status').textContent = 'Giliran Kamu' + inCheck;
        
        whiteInfo.classList.remove('active');
        whiteInfo.querySelector('.status').textContent = 'Menunggu...';
    }
}

// Hubungkan rotasi ketika dicentang atau dihilangkan
autoRotateCb.addEventListener('change', checkRotation);

resetBtn.addEventListener('click', () => {
    game.reset();
    selectedSquare = null;
    possibleMoves = [];
    lastMove = null;
    updateBoard();
});

// Bootstrapper pertama kali nyala
createBoard();
updateBoard();
