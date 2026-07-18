var productCatalog = {
    lip: {
        l1: { name: 'Dior Rouge Dior #999 Velvet',       subtitle: '正紅色',     price: 1200, tag: '唇妝' },
        l2: { name: 'YSL Rouge Pur Couture #R12',        subtitle: '橘調正紅',   price: 1150, tag: '唇妝' },
        l3: { name: 'MAC Matte Lipstick #Velvet Teddy',  subtitle: '奶茶裸粉',   price: 780,  tag: '唇妝' },
        l4: { name: 'Chanel Rouge Coco #434 Mademoiselle', subtitle: '玫瑰豆沙', price: 1250, tag: '唇妝' },
        l5: { name: 'NARS Powermatte #Dragon Girl',      subtitle: '亮橘紅',     price: 980,  tag: '唇妝' }
    },
    eye: {
        e1: { name: 'MAC Eyeshadow #Soft Brown',          subtitle: '大地色必備',   price: 680,  tag: '眼妝' },
        e2: { name: 'Charlotte Tilbury Pillow Talk 眼影盤', subtitle: '裸粉玫瑰調', price: 2200, tag: '眼妝' },
        e3: { name: 'Urban Decay Naked3 眼影盤',          subtitle: '玫瑰裸色系',  price: 2100, tag: '眼妝' },
        e4: { name: 'NARS Duo Eyeshadow #Star Struck',    subtitle: '香檳金',      price: 1450, tag: '眼妝' }
    },
    base: {
        b1: { name: 'Dior Forever Foundation #2N',          subtitle: '中性偏黃底色',           price: 1750, tag: '底妝' },
        b2: { name: 'Estée Lauder Double Wear #1W2 Sand',    subtitle: '持妝力強，適合亞洲膚色', price: 1650, tag: '底妝' },
        b3: { name: 'NARS Natural Radiant Longwear #Deauville', subtitle: '自然偏黃調',         price: 1780, tag: '底妝' },
        b4: { name: 'MAC Studio Fix Fluid #NC30',            subtitle: '亞洲人氣色號，中等膚色偏黃', price: 1180, tag: '底妝' }
    }
};

function buildCartScreen() {
    var items = [];
    if (activeLipId)  items.push(Object.assign({}, productCatalog.lip[activeLipId],  { color: activeLipColor }));
    if (activeEyeId)  items.push(Object.assign({}, productCatalog.eye[activeEyeId],  { color: activeEyeColor }));
    if (activeBaseId) items.push(Object.assign({}, productCatalog.base[activeBaseId], { color: activeBaseColor }));

    var cartItemsEl   = document.getElementById('cart-items');
    var cartEmptyEl   = document.getElementById('cart-empty');
    var cartSummaryEl = document.getElementById('cart-summary');
    cartItemsEl.innerHTML = '';

    if (items.length === 0) {
        cartEmptyEl.style.display = 'flex';
        cartSummaryEl.classList.add('hidden');
    } else {
        cartEmptyEl.style.display = 'none';
        cartSummaryEl.classList.remove('hidden');
        var total = 0;
        items.forEach(function(item){
            total += item.price;
            var el = document.createElement('div');
            el.className = 'flex items-center gap-4 p-4 bg-white rounded-2xl border border-gray-100 shadow-sm';
            el.innerHTML =
                '<div class="w-14 h-14 rounded-xl flex-shrink-0 shadow-sm" style="background:' + (item.color || '#ccc') + '; opacity:0.85;"></div>' +
                '<div class="flex-grow min-w-0">' +
                    '<p class="text-[10px] font-bold tracking-widest text-gray-300 uppercase">' + item.tag + '</p>' +
                    '<p class="text-sm font-bold text-[#1a1a1a] mt-0.5 truncate">' + item.name + '</p>' +
                    '<p class="text-[10px] text-gray-400 mt-0.5">' + item.subtitle + '</p>' +
                '</div>' +
                '<div class="flex-shrink-0 text-right">' +
                    '<p class="text-sm font-bold text-[#1a1a1a]">NT$ ' + item.price.toLocaleString() + '</p>' +
                    '<p class="text-[9px] text-gray-300 mt-1">x 1</p>' +
                '</div>';
            cartItemsEl.appendChild(el);
        });
        document.getElementById('subtotal-price').textContent = 'NT$ ' + total.toLocaleString();
        document.getElementById('total-price').textContent    = 'NT$ ' + total.toLocaleString();
    }
}

function showCartScreen() {
    buildCartScreen();
    document.querySelector('.max-w-md.mx-auto.min-h-screen').style.display = 'none';
    var cs = document.getElementById('cart-screen');
    cs.classList.remove('hidden');
    cs.scrollTop = 0;
}
function hideCartScreen() {
    document.getElementById('cart-screen').classList.add('hidden');
    document.querySelector('.max-w-md.mx-auto.min-h-screen').style.display = 'flex';
}

document.getElementById('cart-btn').addEventListener('click', showCartScreen);
document.getElementById('cart-back-btn').addEventListener('click', hideCartScreen);
document.getElementById('cart-back-btn2').addEventListener('click', hideCartScreen);