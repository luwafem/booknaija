import { useState, useEffect, useMemo } from 'react';
import { XIcon, CalendarIcon } from './Icons';
import { getCsrfToken } from '../lib/csrf';
import { formatWhatsAppNumber, onAccent, readableAccent } from './bio/siteUtils';

// Cloudinary config (must match Signup.jsx)
const CLOUD_NAME = 'deexaiik4';
const UPLOAD_PRESET = 'BizUploads';

// Keep in sync with MAX_QUANTITY in netlify/functions/_utils/catalog-pricing.cjs.
const MAX_ITEM_QTY = 99;

export default function BookingForm({
  biz,
  selectedId,
  selectedProducts = [],
  onDeselect,
  onProductDeselect,
  reference,
  productVariants = {},
  selectedFood = [],
  foodVariants = {},
  onFoodDeselect,
  selectedCar = null,
  onCarDeselect
}) {
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');

  const [rentalStart, setRentalStart] = useState('');
  const [rentalEnd, setRentalEnd] = useState('');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [loading, setLoading] = useState(false);
  const [ok, setOk] = useState(false);
  const [err, setErr] = useState('');
  const [booking, setBooking] = useState(null);

  // --- OFFLINE PAYMENT STATE ---
  const [paymentMethod, setPaymentMethod] = useState('offline');
  const [proofImage, setProofImage] = useState('');
  const [offlineSubmitting, setOfflineSubmitting] = useState(false);
  // ----------------------------------

  // --- DYNAMIC BANK LIST STATE ---
  const [allBanks, setAllBanks] = useState([]);
  // ------------------------------------

  const [productQuantities, setProductQuantities] = useState({});

  useEffect(() => {
    setProductQuantities(prev => {
      const next = { ...prev };
      let changed = false;
      selectedProducts.forEach(id => {
        if (!next[id]) { next[id] = 1; changed = true; }
      });
      Object.keys(next).forEach(id => {
        if (!selectedProducts.includes(id)) { delete next[id]; changed = true; }
      });
      return changed ? next : prev;
    });
  }, [selectedProducts]);

  // Ensure Cloudinary script is loaded
  useEffect(() => {
    if (!window.cloudinary) {
      const script = document.createElement('script');
      script.src = 'https://widget.cloudinary.com/v2.0/global/all.js';
      script.async = true;
      document.body.appendChild(script);
    }
  }, []);

  // --- FETCH BANKS FOR DISPLAY ---
  useEffect(function() {
    fetch('/.netlify/functions/list-banks')
      .then(function(res) { return res.json(); })
      .then(function(data) { 
        if (Array.isArray(data)) setAllBanks(data); 
      })
      .catch(function(err) { 
        console.error('Failed to load bank names:', err); 
      });
  }, []);
  // -------------------------------------

  function updateProductQty(productId, delta) {
    setProductQuantities(prev => {
      const current = prev[productId] || 1;
      const nextVal = Math.min(MAX_ITEM_QTY, Math.max(1, current + delta));
      if (nextVal === current) return prev;
      return { ...prev, [productId]: nextVal };
    });
  }

  // --- HANDLE PROOF UPLOAD ---
  const handleProofUpload = () => {
    if (!window.cloudinary) {
      setErr('Image upload widget is still loading, please try again in a moment.');
      return;
    }
    const widget = window.cloudinary.createUploadWidget(
      {
        cloudName: CLOUD_NAME,
        uploadPreset: UPLOAD_PRESET,
        sources: ['local', 'camera'],
        multiple: false,
        maxFiles: 1,
      },
      (error, result) => {
        if (!error && result.event === 'success') {
          setProofImage(result.info.secure_url);
        }
      }
    );
    widget.open();
  };
  // ---------------------------------

  // --- HELPER TO RESOLVE BANK NAME ---
  function resolveBankName(value) {
    if (!value) return 'Contact Business';
    if (/^\d{2,6}$/.test(value)) {
      var found = allBanks.find(function(b) { return b.code === value; });
      return found ? found.name : value;
    }
    return value;
  }
  // ---------------------------------

  const accent = biz.accent || '#c8a97e';
  const theme = biz.theme || 'light';
  const isDark = theme === 'dark';
  // Prices and labels sit on card surfaces, while filled controls use the raw
  // accent with whichever text colour reads best on top of it.
  const accentText = readableAccent(accent, isDark, isDark ? '#111114' : '#ffffff');
  const accentFillText = onAccent(accent);

  const svc = biz.services?.find((s) => s.id === selectedId);
  const selectedPrds = biz.products?.filter((p) => selectedProducts.includes(p.id)) || [];
  const selectedFd = biz.food?.filter((f) => selectedFood.includes(f.id)) || [];

  const isService = !!svc;
  const isProduct = selectedPrds.length > 0;
  const isFood = selectedFd.length > 0;
  const isCar = !!selectedCar;

  const isRental = isCar && selectedCar.type === 'rent';
  const isSale = isCar && selectedCar.type === 'sale';

  const hasSelection = isService || isProduct || isFood || isCar;

  const getProductVariant = (id) => productVariants[id] || {};

  const totalAmount = useMemo(() => {
    if (isCar) {
      if (isRental && rentalStart && rentalEnd) {
        const start = new Date(rentalStart + 'T00:00:00Z');
        const end = new Date(rentalEnd + 'T00:00:00Z');
        const diffTime = end - start;
        if (Number.isFinite(diffTime) && diffTime > 0) {
          let diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
          if (diffDays < 1) diffDays = 1;
          return selectedCar.price * diffDays;
        }
        return selectedCar.price;
      } else if (isSale) {
        return 5000;
      }
      return selectedCar.price;
    }

    if (isFood) {
      return selectedFd.reduce((sum, f) => {
        const v = foodVariants[f.id];
        return sum + (v ? v.finalPrice : 0);
      }, 0);
    }

    if (isProduct) {
      return selectedPrds.reduce((sum, p) => {
        const hasDiscount = p.discount_enabled && p.discount_price > 0;
        const price = hasDiscount ? p.discount_price : p.price;
        const qty = productQuantities[p.id] || 1;
        return sum + (price * qty);
      }, 0);
    }

    if (svc) {
      const hasDiscount = svc.discount_enabled && svc.discount_price > 0;
      return hasDiscount ? svc.discount_price : svc.price;
    }

    return 0;
  }, [isCar, selectedCar, isRental, rentalStart, rentalEnd, isSale, isFood, selectedFd, foodVariants, isProduct, selectedPrds, svc, productQuantities]);

  const itemNames = useMemo(() => {
    if (isCar) {
      if (isRental) {
        return `Rental: ${selectedCar.name} (${rentalStart} to ${rentalEnd})`;
      }
      return `Viewing: ${selectedCar.name}`;
    }

    if (isFood) {
      return selectedFd.map(f => {
        const v = foodVariants[f.id];
        if (!v) return f.name;
        const addonsList = Object.values(v.addons || {}).flat().filter(Boolean).map(a => a.name).join(', ');
        return `${v.quantity}x ${f.name}${addonsList ? ` (${addonsList})` : ''}`;
      }).join('; ');
    }

    if (isProduct) {
      return selectedPrds.map(p => {
        const v = getProductVariant(p.id);
        const qty = productQuantities[p.id] || 1;
        const parts = [`${qty > 1 ? qty + 'x ' : ''}${p.name}`];
        if (v.size) parts.push(`Size: ${v.size}`);
        if (v.color) parts.push(`Color: ${v.color}`);
        const hasDiscount = p.discount_enabled && p.discount_price > 0;
        if (hasDiscount) parts.push(`Discount Applied`);
        return parts.join(', ');
      }).join('; ');
    }

    if (svc) {
      const hasDiscount = svc.discount_enabled && svc.discount_price > 0;
      return hasDiscount ? `${svc.name} (Discount Applied)` : svc.name;
    }

    return '';
  }, [isCar, selectedCar, isRental, rentalStart, rentalEnd, isFood, selectedFd, foodVariants, isProduct, selectedPrds, svc, productQuantities]);

  useEffect(() => {
    if (!reference) return;
    setLoading(true);

    fetch('/.netlify/functions/create-booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: biz.slug, reference, calendarId: biz.calendarId }),
    })
    .then(async (r) => {
      const text = await r.text();
      try { return JSON.parse(text); }
      catch { return { error: `Server error: ${text.substring(0, 200)}` }; }
    })
    .then((d) => {
      if (d.success) {
        setBooking(d.booking);
        setOk(true);
      } else {
        setErr(d.error || 'Booking failed');
      }
    })
    .catch((e) => {
      setErr('Network error: ' + e.message);
    })
    .finally(() => setLoading(false));
  }, [reference, biz.slug, biz.calendarId]);

  async function pay(e) {
    e.preventDefault();
    if (!hasSelection) return;

    if (isRental) {
      if (!rentalStart || !rentalEnd) {
        setErr('Please choose your pick-up and return dates.');
        return;
      }
      if (new Date(rentalEnd + 'T00:00:00Z') <= new Date(rentalStart + 'T00:00:00Z')) {
        setErr('Return date must be after the pick-up date.');
        return;
      }
    }

    // --- OFFLINE FLOW ---
    if (paymentMethod === 'offline') {
      if (!proofImage) {
        setErr('Please upload a screenshot of your transfer.');
        return;
      }
      setOfflineSubmitting(true);
      setErr('');

      try {
        const res = await fetch('/.netlify/functions/submit-offline-booking', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': getCsrfToken(),
          },
          body: JSON.stringify({
            slug: biz.slug,
            name, email, phone, address,
            date: (isProduct || isRental) ? 'N/A' : date,
            time: (isProduct || isRental) ? 'N/A' : time,
            amount: totalAmount,
            proofImageUrl: proofImage,
            type: isCar ? (isRental ? 'car_rental' : 'car_viewing') : (isFood ? 'food' : (isProduct ? 'product' : 'service')),
            items: { 
               products: isProduct ? selectedPrds.map(p => ({ ...p, qty: productQuantities[p.id]||1 })) : [],
               food: isFood ? selectedFd.map(f => ({ ...f, ...foodVariants[f.id] })) : [],
               car: isCar ? {
                 ...selectedCar,
                 startDate: isRental ? rentalStart : null,
                 endDate: isRental ? rentalEnd : null,
               } : null,
               service: svc
            },
            summary: itemNames
          }),
        });
        
        const data = await res.json();
        if (data.success) {
            localStorage.setItem('payCtx', JSON.stringify({
                amount: totalAmount,
                type: isCar ? (isRental ? 'car_rental' : 'car_viewing') : (isFood ? 'food' : (isProduct ? 'product' : 'service')),
                serviceName: itemNames,
                date: (isProduct || isRental) ? 'N/A' : (isRental ? rentalStart : date),
                time: (isProduct || isRental) ? 'N/A' : time,
                address: (isProduct || isFood || isRental) ? address : 'N/A',
                customerName: name,
                customerEmail: email,
                customerPhone: phone,
                proofImage: proofImage,
                products: isProduct ? selectedPrds.map(p => {
                  const v = getProductVariant(p.id);
                  const hasDiscount = p.discount_enabled && p.discount_price > 0;
                  const qty = productQuantities[p.id] || 1;
                  return {
                    name: p.name,
                    price: hasDiscount ? p.discount_price : p.price,
                    originalPrice: hasDiscount ? p.price : null,
                    size: v.size || null,
                    color: v.color || null,
                    productCode: p.product_code || null,
                    quantity: qty
                  };
                }) : [],
                food: isFood ? selectedFd.map(f => {
                  const v = foodVariants[f.id];
                  return { name: f.name, quantity: v.quantity, addons: v.addons, finalPrice: v.finalPrice };
                }) : [],
                car: isCar ? {
                  name: selectedCar.name,
                  type: selectedCar.type,
                  price: selectedCar.price,
                  dates: isRental ? `${rentalStart} to ${rentalEnd}` : null
                } : null,
            }));

            setBooking({
                serviceName: itemNames,
                type: isCar ? (isRental ? 'car_rental' : 'car_viewing') : (isFood ? 'food' : (isProduct ? 'product' : 'service')),
                amount: totalAmount,
                date: date,
                time: time,
                name: name,
                email: email,
                phone: phone,
                address: address,
                paymentMethod: 'offline',
                bookingRef: data.bookingId || '',
            });
            setOk(true);
        } else {
            setErr(data.error || 'Failed to submit booking.');
        }
      } catch {
        setErr('Network error.');
      } finally {
        setOfflineSubmitting(false);
      }
      return;
    }
    // -------------------

    // --- EXISTING PAYSTACK FLOW (with server-side price validation) ---
    setLoading(true);
    setErr('');

    try {
      let bookingDate = date;
      let bookingTime = time;

      if (isCar) {
        if (isRental) {
           bookingDate = rentalStart;
           bookingTime = `Until: ${rentalEnd}`;
        } else {
           bookingDate = date;
           bookingTime = time;
        }
      }

      // Build structured items for server validation
      const itemsPayload = {
        service: isService ? { id: selectedId, quantity: 1 } : null,
        products: isProduct ? selectedPrds.map(p => ({
          id: p.id,
          quantity: productQuantities[p.id] || 1,
          size: productVariants[p.id]?.size || null,
          color: productVariants[p.id]?.color || null,
        })) : [],
        food: isFood ? selectedFd.map(f => ({
          id: f.id,
          quantity: foodVariants[f.id]?.quantity || 1,
          addons: foodVariants[f.id]?.addons || {},
        })) : [],
        car: isCar ? {
          id: selectedCar.id,
          type: selectedCar.type,
          startDate: isRental ? rentalStart : null,
          endDate: isRental ? rentalEnd : null,
        } : null,
      };

      const r = await fetch('/.netlify/functions/initialize-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: biz.slug,
          type: isCar ? (isRental ? 'car_rental' : 'car_viewing') : (isFood ? 'food' : (isProduct ? 'product' : 'service')),
          items: itemsPayload,
          // Keep amount as client-side reference (server will ignore it)
          amount: totalAmount,
          date: (isProduct || isRental) ? 'N/A' : bookingDate,
          time: (isProduct || isRental) ? 'N/A' : bookingTime,
          address: (isProduct || isFood || isRental) ? address : 'N/A',
          name, email, phone, calendarId: biz.calendarId,
        }),
      });
      const d = await r.json();
      if (d.authorization_url) {
        try {
          localStorage.setItem('payCtx', JSON.stringify({
            amount: totalAmount,
            type: isCar ? (isRental ? 'car_rental' : 'car_viewing') : (isFood ? 'food' : (isProduct ? 'product' : 'service')),
            serviceName: itemNames,
            date: (isProduct || isRental) ? 'N/A' : bookingDate,
            time: (isProduct || isRental) ? 'N/A' : bookingTime,
            address: (isProduct || isFood || isRental) ? address : 'N/A',
            customerName: name,
            customerEmail: email,
            customerPhone: phone,
            products: isProduct ? selectedPrds.map(p => {
              const v = getProductVariant(p.id);
              const hasDiscount = p.discount_enabled && p.discount_price > 0;
              const qty = productQuantities[p.id] || 1;
              return {
                name: p.name,
                price: hasDiscount ? p.discount_price : p.price,
                originalPrice: hasDiscount ? p.price : null,
                size: v.size || null,
                color: v.color || null,
                productCode: p.product_code || null,
                quantity: qty
              };
            }) : [],
            food: isFood ? selectedFd.map(f => {
              const v = foodVariants[f.id];
              return { name: f.name, quantity: v.quantity, addons: v.addons, finalPrice: v.finalPrice };
            }) : [],
            car: isCar ? {
              name: selectedCar.name,
              type: selectedCar.type,
              price: selectedCar.price,
              dates: isRental ? `${rentalStart} to ${rentalEnd}` : null
            } : null,
          }));
        } catch {
          // Ignore storage failures and continue to the payment page.
        }
        window.location.href = d.authorization_url;
      }
      else setErr(d.error || 'Payment failed');
    } catch { setErr('Network error'); }
    setLoading(false);
  }

  const cardBg = isDark ? 'bg-white/[0.03]' : 'bg-white';
  const cardBorder = isDark ? 'border-white/10' : 'border-zinc-200';
  const innerBg = isDark ? 'bg-white/5' : 'bg-zinc-50';
  const textPrimary = isDark ? 'text-white' : 'text-zinc-900';
  const textSecondary = isDark ? 'text-zinc-100' : 'text-zinc-800';
  const textTertiary = isDark ? 'text-zinc-300' : 'text-zinc-700';
  const textMuted = isDark ? 'text-zinc-400' : 'text-zinc-600';
  const textFaint = isDark ? 'text-zinc-400' : 'text-zinc-600';
  const textDim = isDark ? 'text-zinc-400' : 'text-zinc-600';
  const dividerBorder = isDark ? 'border-white/10' : 'border-zinc-200';
  const imgBg = isDark ? 'bg-zinc-950' : 'bg-zinc-100';
  const imgBorder = isDark ? 'border-white/10' : 'border-zinc-200';
  const badgeBg = isDark ? 'bg-white/10' : 'bg-zinc-100';
  const hoverBg = isDark ? 'hover:bg-white/10' : 'hover:bg-zinc-100';
  const clearHover = isDark ? 'text-zinc-400 hover:text-red-400' : 'text-zinc-600 hover:text-red-600';
  const sectionLabel = `text-[11px] font-bold ${textFaint} uppercase tracking-widest`;
  const statePanel = `mx-auto w-full max-w-2xl rounded-3xl border px-6 py-12 text-center sm:px-10 sm:py-14 ${cardBg} ${cardBorder}`;

  const inputBase = isDark
    ? 'w-full bg-white/[0.04] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-500 transition-all duration-200 focus:border-white/30 focus:bg-white/[0.06]'
    : 'w-full bg-white border border-zinc-200 rounded-xl px-4 py-3 text-sm text-zinc-900 placeholder-zinc-400 transition-all duration-200 focus:border-zinc-400';

  const labelStyle = `block text-[11px] ${textFaint} uppercase tracking-[0.15em] mb-2 font-semibold`;

  // Success screen
  if (ok && booking) {
    const ctx = (() => {
      try { return JSON.parse(localStorage.getItem('payCtx') || '{}'); } catch { return {}; }
    })();

    const isProductOk = booking.type === 'product' || ctx.type === 'product';
    const isFoodOk = booking.type === 'food' || ctx.type === 'food';
    const isCarOk = booking.type === 'car_rental' || booking.type === 'car_viewing' || ctx.type === 'car_rental' || ctx.type === 'car_viewing';
    const isOffline = booking.paymentMethod === 'offline' || !!ctx.proofImage;

    // Paystack returns the verified amount in kobo; offline bookings store naira.
    const rawBookingAmount = Number(booking.amount);
    const normalizedBookingAmount = Number.isFinite(rawBookingAmount) && rawBookingAmount > 0
      ? (isOffline ? rawBookingAmount : rawBookingAmount / 100)
      : 0;
    const paymentAmount = normalizedBookingAmount || Number(ctx.amount) || totalAmount || 0;
    const bookingReference = booking.bookingRef || booking.reference || reference || '';

    let nextStep = 'The business will contact you to confirm your appointment. A receipt has been sent to your email.';
    if (isOffline) {
      nextStep = 'The business will check your transfer receipt and confirm your booking on WhatsApp.';
    } else if (isProductOk || isFoodOk) {
      nextStep = 'The business will confirm your order and arrange delivery using the details you provided.';
    } else if (isCarOk) {
      nextStep = 'The business will contact you to confirm the vehicle details and next steps.';
    }

    let calUrl = '#';
    if (!isProductOk && !isFoodOk && !isCarOk && booking.date && booking.time) {
      const [h, min] = booking.time.split(':').map(Number);
      const end = `${String(Math.floor((h * 60 + min + 60) / 60)).padStart(2, '0')}:${String((h * 60 + min + 60) % 60).padStart(2, '0')}`;
      const gd = booking.date.replace(/-/g, '');
      calUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(booking.serviceName)}+with+${encodeURIComponent(biz.name)}&dates=${gd}T${booking.time.replace(':', '')}00/${gd}T${end.replace(':', '')}00&ctz=Africa/Lagos`;
    }

    let waMessage = `Hi ${biz.name},\n\nI just made a ${isFoodOk ? 'food order' : (isProductOk ? 'purchase' : (isCarOk ? (ctx.car?.type === 'rent' ? 'car rental reservation' : 'car viewing appointment') : 'booking'))} on your page.\n\n`;

    waMessage += `*Customer Details:*\n`;
    waMessage += `Name: ${booking.name || ctx.customerName || name}\n`;
    waMessage += `Email: ${booking.email || ctx.customerEmail || email}\n`;
    waMessage += `Phone: ${booking.phone || ctx.customerPhone || phone}\n\n`;

    if (isOffline && ctx.proofImage) {
      waMessage += `*Payment Proof (Screenshot):*\n${ctx.proofImage}\n\n`;
    }

    if (isCarOk) {
      const car = ctx.car || {};
      waMessage += `*Car Details:*\n`;
      waMessage += `Car: ${car.name}\n`;
      if (car.type === 'rent') {
        waMessage += `Dates: ${car.dates}\n`;
      } else {
        waMessage += `Viewing Date: ${booking.date || ctx.date}\n`;
        waMessage += `Time: ${booking.time || ctx.time}\n`;
      }
      waMessage += `Total: ₦${paymentAmount.toLocaleString()}\n`;
      if (car.type === 'rent') {
        waMessage += `Pickup/Delivery Address: ${booking.address || ctx.address || address}\n`;
      }
    }
    else if (isFoodOk) {
      waMessage += `*Food Order:*\n`;
      const storedFood = ctx.food || [];
      if (storedFood.length > 0) {
        storedFood.forEach((f) => {
          const addonsString = Object.values(f.addons || {}).flat().map(a => a.name).join(', ');
          waMessage += `• ${f.quantity}x ${f.name}`;
          if (addonsString) waMessage += ` (${addonsString})`;
          waMessage += `\n`;
        });
      } else {
        waMessage += `• ${booking.serviceName}\n`;
      }
      waMessage += `\n*Total:* ₦${paymentAmount.toLocaleString()}\n`;
      waMessage += `*Delivery Address:* ${booking.address || ctx.address || address}\n`;
    }
    else if (isProductOk) {
      waMessage += `*Order Details:*\n`;
      const storedProducts = ctx.products || [];
      if (storedProducts.length > 0) {
        storedProducts.forEach((p) => {
          const qty = p.quantity || 1;
          let itemLine = `• ${qty > 1 ? qty + 'x ' : ''}${p.name}`;
          if (p.size) itemLine += ` | Size: ${p.size}`;
          if (p.color) itemLine += ` | Color: ${p.color}`;
          if (p.productCode) itemLine += ` | Code: ${p.productCode}`;
          const lineTotal = p.price * qty;
          itemLine += ` - ₦${lineTotal.toLocaleString()}`;
          if (qty > 1) {
            itemLine += ` (₦${p.price.toLocaleString()} each)`;
          }
          if (p.originalPrice) {
            const origLineTotal = p.originalPrice * qty;
            itemLine += ` (Was: ₦${origLineTotal.toLocaleString()})`;
          }
          waMessage += `${itemLine}\n`;
        });
      } else {
        const orderItems = booking.serviceName || '';
        if (orderItems.includes(';')) {
          orderItems.split(';').forEach(item => waMessage += `• ${item.trim()}\n`);
        } else if (orderItems) {
          waMessage += `• ${orderItems}\n`;
        }
      }
      waMessage += `\n*Total:* ₦${paymentAmount.toLocaleString()}\n`;
      waMessage += `*Delivery Address:* ${booking.address || ctx.address || address}\n`;
    }
    else {
      waMessage += `*Booking Details:*\n`;
      waMessage += `Service: ${booking.serviceName || ctx.serviceName || svc?.name || ''}\n`;
      waMessage += `Date: ${booking.date || ctx.date || date}\n`;
      waMessage += `Time: ${booking.time || ctx.time || time}\n`;
      waMessage += `Price: ₦${paymentAmount.toLocaleString()}\n`;
    }

    if (bookingReference) {
      waMessage += `\n*Ref:* ${bookingReference}\n`;
    }

    waMessage += `\nLooking forward to hearing from you!`;

    const waNumber = formatWhatsAppNumber(biz.whatsapp || biz.phone);
    const waLink = `https://wa.me/${waNumber}?text=${encodeURIComponent(waMessage)}`;

    return (
      <div className={statePanel}>
        <div
          className="w-16 h-16 rounded-full mx-auto mb-5 flex items-center justify-center border"
          style={{ backgroundColor: accent + '14', color: accentText, borderColor: accent + '30' }}
        >
          <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h2 className={`text-2xl font-semibold tracking-tight ${textPrimary}`}>
          {isCarOk ? (ctx.car?.type === 'rent' ? 'Rental Reserved!' : 'Scheduled') : (isFoodOk ? 'Order Placed!' : (isProductOk ? 'Order Confirmed!' : (isOffline ? 'Booking Submitted!' : 'Booking Confirmed!')))}
        </h2>
        <p className={`${textMuted} mt-3 text-sm leading-relaxed`}>{booking.serviceName}</p>
        <p className={`${textDim} mt-1.5 text-sm`}>
          {isOffline ? 'Please confirm the details on WhatsApp.' : 'Check your email for your Paystack receipt.'}
        </p>

        <div className={`mx-auto mt-6 w-full max-w-md rounded-2xl border text-left ${innerBg} ${dividerBorder}`}>
          <dl>
            <div className="flex items-baseline justify-between gap-4 px-4 py-3">
              <dt className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${textFaint}`}>
                {isOffline ? 'Amount due' : 'Total paid'}
              </dt>
              <dd className="text-base font-bold tabular-nums" style={{ color: accentText }}>
                ₦{paymentAmount.toLocaleString()}
              </dd>
            </div>
            {bookingReference && (
              <div className={`flex items-baseline justify-between gap-4 border-t px-4 py-3 ${dividerBorder}`}>
                <dt className={`shrink-0 text-[11px] font-semibold uppercase tracking-[0.14em] ${textFaint}`}>
                  Booking reference
                </dt>
                <dd className={`min-w-0 break-all text-right font-mono text-[11px] leading-relaxed ${textSecondary}`}>
                  {bookingReference}
                </dd>
              </div>
            )}
          </dl>
        </div>

        <div
          className="mx-auto mt-3 w-full max-w-md rounded-2xl border px-4 py-3 text-left"
          style={{ backgroundColor: accent + '0a', borderColor: accent + '26' }}
        >
          <p className="text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: accentText }}>
            What happens next
          </p>
          <p className={`mt-1 text-xs leading-relaxed ${textMuted}`}>{nextStep}</p>
        </div>

        <div className="mx-auto mt-6 flex w-full max-w-md flex-col items-center gap-3">
          {!isProductOk && !isFoodOk && !isCarOk && !isOffline && (
            <a
              href={calUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 w-full px-6 py-3.5 rounded-full text-sm font-semibold transition-all hover:brightness-95"
              style={{ backgroundColor: accent + '14', color: accentText, border: `1px solid ${accent}30` }}
            >
              <CalendarIcon /> Add to Google Calendar
            </a>
          )}

          {waNumber && (
            <a
              href={waLink}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 w-full px-6 py-3.5 rounded-full text-sm font-bold transition-all hover:brightness-95 active:scale-[0.98]"
              style={{ backgroundColor: '#25D366', color: onAccent('#25D366') }}
            >
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
              Confirm on WhatsApp
            </a>
          )}
        </div>

        <a
          href={`/${biz.slug}`}
          className={`inline-flex items-center gap-2 mt-7 text-xs font-semibold ${textMuted} hover:opacity-70 transition-opacity`}
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          Back to page
        </a>
      </div>
    );
  }

  if (reference && loading) return (
    <div className={statePanel}>
      <div className={`flex items-center justify-center gap-3 ${textMuted} text-sm`}>
        <div
          className="w-4 h-4 border-2 rounded-full animate-spin"
          style={{ borderColor: accent + '33', borderTopColor: accent }}
        />
        Verifying payment...
      </div>
    </div>
  );

  if (reference && err) return (
    <div className={statePanel}>
      <div className={`w-14 h-14 rounded-full mx-auto mb-4 flex items-center justify-center text-xl font-bold ${isDark ? 'bg-red-500/10 border border-red-500/20 text-red-300' : 'bg-red-50 border border-red-200 text-red-600'}`}>
        !
      </div>
      <p className={`text-sm font-medium ${isDark ? 'text-red-300' : 'text-red-700'}`}>{err}</p>
      <a
        href={`/${biz.slug}`}
        className={`inline-flex items-center gap-2 mt-6 text-sm font-semibold hover:opacity-70 transition-opacity`}
        style={{ color: accentText }}
      >
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        Back to page
      </a>
    </div>
  );

  if (!hasSelection) return (
    <div className={statePanel}>
      <div
        className="w-12 h-12 rounded-full mx-auto mb-4 flex items-center justify-center border"
        style={{ backgroundColor: accent + '14', borderColor: accent + '30', color: accentText }}
      >
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.042 21.672L13.684 16.6m0 0l-2.51 2.225.567-2.226m-2.51-2.225l.567 2.226m-2.51-2.225l2.51 2.225a.75.75 0 01-.554-.759l-1.285-5.137a3 3 0 00-1.794-2.187L2.77 5.313a.75.75 0 01.85-.748l7.4 2.246a3 3 0 011.75 2.187l1.78 7.127a.75.75 0 01-.851.748L12 14.5l-4.995 1.721a.75.75 0 01-.463-1.549z" />
        </svg>
      </div>
      <p className={`${textPrimary} text-base font-semibold`}>No items selected yet</p>
      <p className={`${textMuted} mx-auto mt-2 max-w-sm text-sm leading-relaxed`}>
        Go back to the business page to add a service, product, food item, or vehicle to your booking.
      </p>
      <a
        href={`/${biz.slug}`}
        className="mt-6 inline-flex items-center justify-center rounded-full px-6 py-3 text-[11px] font-bold uppercase tracking-[0.14em] transition-all duration-300 hover:brightness-110 active:scale-[0.98]"
        style={{ backgroundColor: accent, color: accentFillText }}
      >
        Back to {biz.name}
      </a>
    </div>
  );

  const totalProductItems = selectedPrds.reduce((sum, p) => sum + (productQuantities[p.id] || 1), 0);

  // Resolve bank details from biz object
  const displayBankName = resolveBankName(biz.settlementBank);
  const displayAccountName = biz.accountName || 'Contact Business';
  const displayAccountNumber = biz.accountNumber || 'Contact Business';

  return (
    <form
      onSubmit={pay}
      className="mx-auto grid w-full max-w-2xl grid-cols-1 gap-6 lg:max-w-none lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start"
    >
      <aside
        aria-label="Order summary"
        className="space-y-4 lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:pr-1"
      >
        <h2 className={`px-1 ${sectionLabel}`}>Order summary</h2>

      {isCar && (
        <div className={`p-5 rounded-2xl ${cardBg} border ${cardBorder}`} style={{ borderColor: `${accent}26` }}>
          <div className="flex gap-4">
            <img src={selectedCar.image || selectedCar.images?.[0]} className={`w-20 h-20 rounded-xl object-cover ${imgBg} border ${imgBorder}`} alt={selectedCar.name} />
            <div className="flex-1">
              <div className="flex justify-between items-start gap-3">
                <h3 className={`font-bold ${textSecondary}`}>{selectedCar.name}</h3>
                <button
                  type="button"
                  onClick={onCarDeselect}
                  className={`${textFaint} hover:text-red-400 transition-colors`}
                  aria-label="Remove vehicle from booking"
                >
                  <XIcon className="w-4 h-4" />
                </button>
              </div>
              <p className={`text-xs ${textFaint} mt-1`}>{selectedCar.year} • {selectedCar.transmission}</p>

              {isRental ? (
                <div className={`mt-3 p-2.5 ${innerBg} rounded-lg flex justify-between items-center gap-3`}>
                  <span className={`text-xs ${textMuted}`}>Rate</span>
                  <span className="text-sm font-bold" style={{ color: accentText }}>₦{selectedCar.price.toLocaleString()} / day</span>
                </div>
              ) : (
                <div className={`mt-3 p-2.5 ${innerBg} rounded-lg flex justify-between items-center gap-3`}>
                  <span className={`text-xs ${textMuted}`}>Viewing Fee</span>
                  <span className="text-sm font-bold" style={{ color: accentText }}>₦5,000</span>
                </div>
              )}
            </div>
          </div>

        </div>
      )}

      {isService && (
        <div className={`flex items-center justify-between p-5 rounded-2xl ${cardBg} border ${cardBorder}`}
          style={{ borderColor: `${accent}26` }}>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className={`text-sm font-semibold truncate ${textSecondary}`}>{svc.name}</p>
              {svc.discount_enabled && svc.discount_price > 0 && (
                <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${isDark ? 'bg-red-500/20 border-red-500/30 text-red-300' : 'bg-red-50 border-red-200 text-red-700'}`}>
                  DISCOUNT
                </span>
              )}
            </div>
            <p className={`text-xs ${textFaint} mt-1`}>{svc.duration}</p>
          </div>
          <div className="flex items-center gap-4 flex-shrink-0 ml-3">
            <div className="text-right">
              <p className="text-sm font-bold tabular-nums" style={{ color: accentText }}>₦{totalAmount.toLocaleString()}</p>
              {svc.discount_enabled && svc.discount_price > 0 && (
                <p className={`text-[10px] line-through tabular-nums ${textDim}`}>₦{svc.price.toLocaleString()}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onDeselect}
              className={`${textFaint} hover:text-red-400 transition-colors p-1.5 ${hoverBg} rounded-lg`}
              aria-label="Remove service from booking"
            >
              <XIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {isProduct && (
        <div className={`p-5 rounded-2xl ${cardBg} border ${cardBorder} space-y-4`} style={{ borderColor: `${accent}26` }}>
          <div className="flex items-center justify-between">
            <h3 className={sectionLabel}>
              Your Order ({totalProductItems} {totalProductItems === 1 ? 'item' : 'items'})
            </h3>
            <button
              type="button"
              onClick={() => onProductDeselect('all')}
              className={`text-[10px] ${clearHover} transition-colors font-semibold uppercase tracking-wider`}
            >
              Clear all
            </button>
          </div>

          <div className="space-y-3">
            {selectedPrds.map((p) => {
              const variant = getProductVariant(p.id);
              const hasDiscount = p.discount_enabled && p.discount_price > 0;
              const unitPrice = hasDiscount ? p.discount_price : p.price;
              const qty = productQuantities[p.id] || 1;
              const lineTotal = unitPrice * qty;

              return (
                <div key={p.id} className={`flex flex-col gap-3 p-3.5 rounded-xl ${isDark ? 'bg-white/[0.03] border border-white/10' : 'bg-zinc-50 border border-zinc-200'}`}>
                  <div className="flex items-start justify-between">
                    <div className="min-w-0 flex items-center gap-3">
                      {p.image && (
                        <img src={p.image} alt={p.name} className={`w-10 h-10 rounded-lg object-cover flex-shrink-0 border ${imgBorder}`} />
                      )}
                      <div className="flex min-w-0 flex-col">
                        <div className="flex items-center gap-2">
                          <p className={`text-sm font-medium ${textSecondary}`}>{p.name}</p>
                          {hasDiscount && (
                            <span className={`text-[8px] font-bold px-1 py-0.5 rounded ${isDark ? 'bg-red-500/20 text-red-300' : 'bg-red-50 text-red-700'}`}>
                              -{Math.round(((p.price - p.discount_price) / p.price) * 100)}%
                            </span>
                          )}
                        </div>
                        {(variant.size || variant.color || p.product_code) && (
                          <div className={`flex flex-wrap gap-1.5 text-[10px] ${textFaint} mt-0.5`}>
                            {variant.size && <span className={`border px-1.5 rounded ${isDark ? 'border-white/10 bg-white/5' : 'border-zinc-200 bg-white'}`}>Size: {variant.size}</span>}
                            {variant.color && (
                              <span className={`flex items-center gap-1.5 border px-1.5 rounded ${isDark ? 'border-white/10 bg-white/5' : 'border-zinc-200 bg-white'}`}>
                                <span
                                  className={`w-3 h-3 rounded-full border ${isDark ? 'border-zinc-600/30' : 'border-zinc-300'}`}
                                  style={{ backgroundColor: variant.color }}
                                />
                                {variant.color}
                              </span>
                            )}
                            {p.product_code && (
                              <span className={`border px-1.5 rounded font-mono ${isDark ? 'border-white/10 bg-white/5' : 'border-zinc-200 bg-white'}`}>
                                Code: {p.product_code}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onProductDeselect(p.id)}
                      className={`${textFaint} hover:text-red-400 transition-colors p-1 ${hoverBg} rounded-lg flex-shrink-0 ml-2`}
                      aria-label={`Remove ${p.name} from order`}
                    >
                      <XIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between">
                    <div className={`flex items-center rounded-lg overflow-hidden border ${isDark ? 'border-white/10 bg-white/5' : 'border-zinc-200 bg-white'}`}>
                      <button
                        type="button"
                        onClick={() => updateProductQty(p.id, -1)}
                        disabled={qty <= 1}
                        aria-label={`Decrease quantity of ${p.name}`}
                        className={`w-8 h-8 flex items-center justify-center transition-colors ${
                          qty <= 1
                            ? (isDark ? 'text-zinc-600 cursor-not-allowed' : 'text-zinc-300 cursor-not-allowed')
                            : (isDark ? 'text-zinc-300 hover:bg-white/10 hover:text-white' : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900')
                        }`}
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" />
                        </svg>
                      </button>
                      <span className={`w-8 text-center text-xs font-bold tabular-nums ${textTertiary}`}>
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateProductQty(p.id, 1)}
                        disabled={qty >= MAX_ITEM_QTY}
                        aria-label={`Increase quantity of ${p.name}`}
                        className={`w-8 h-8 flex items-center justify-center transition-colors ${
                          qty >= MAX_ITEM_QTY
                            ? (isDark ? 'text-zinc-600 cursor-not-allowed' : 'text-zinc-300 cursor-not-allowed')
                            : (isDark ? 'text-zinc-300 hover:bg-white/10 hover:text-white' : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900')
                        }`}
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                        </svg>
                      </button>
                    </div>

                    <div className="text-right">
                      <p className="text-sm font-bold tabular-nums" style={{ color: accentText }}>
                        ₦{lineTotal.toLocaleString()}
                      </p>
                      {qty > 1 && (
                        <p className={`text-[10px] tabular-nums ${textDim}`}>
                          ₦{unitPrice.toLocaleString()} each
                        </p>
                      )}
                      {hasDiscount && qty > 1 && (
                        <p className={`text-[10px] line-through tabular-nums ${textDim}`}>
                          ₦{(p.price * qty).toLocaleString()}
                        </p>
                      )}
                      {hasDiscount && qty === 1 && (
                        <p className={`text-[10px] line-through tabular-nums ${textDim}`}>
                          ₦{p.price.toLocaleString()}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

        </div>
      )}

      {isFood && (
        <div className={`p-5 rounded-2xl ${cardBg} border ${cardBorder} space-y-4`} style={{ borderColor: `${accent}26` }}>
          <div className="flex items-center justify-between">
            <h3 className={sectionLabel}>Your Order</h3>
            <button
              type="button"
              onClick={() => onFoodDeselect('all')}
              className={`text-[10px] ${clearHover} transition-colors font-semibold uppercase tracking-wider`}
            >
              Clear all
            </button>
          </div>

          <div className="space-y-4">
            {selectedFd.map((f) => {
              const v = foodVariants[f.id];
              if (!v) return null;

              const flatAddons = Object.values(v.addons || {}).flat().filter(Boolean);

              return (
                <div key={f.id} className={`flex flex-col gap-2 p-3.5 rounded-xl ${isDark ? 'bg-white/[0.03] border border-white/10' : 'bg-zinc-50 border border-zinc-200'}`}>
                  <div className="flex justify-between items-start gap-3">
                    <div className="flex gap-3 min-w-0">
                       <div className={`${badgeBg} rounded-lg h-10 w-10 flex-shrink-0 flex items-center justify-center font-bold text-sm ${textTertiary}`}>
                          {v.quantity}
                       </div>
                       <div className="min-w-0">
                          <p className={`text-sm font-semibold ${textSecondary}`}>{f.name}</p>
                          {flatAddons.length > 0 && (
                            <p className={`text-[10px] ${textFaint} truncate max-w-[150px]`}>
                              {flatAddons.map(a => a.name).join(', ')}
                            </p>
                          )}
                       </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-sm font-bold" style={{ color: accentText }}>₦{v.finalPrice.toLocaleString()}</p>
                      <button type="button" onClick={() => onFoodDeselect(f.id)} className={`text-[10px] ${isDark ? 'text-red-400 hover:text-red-300' : 'text-red-600 hover:text-red-700'} mt-1`}>Remove</button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

        </div>
      )}

        <div
          className={`flex items-baseline justify-between gap-4 rounded-2xl border px-5 py-4 ${cardBg} ${cardBorder}`}
          style={{ borderColor: `${accent}26` }}
        >
          <span className={`text-sm font-semibold ${textSecondary}`}>
            {isRental && (!rentalStart || !rentalEnd) ? 'Rate per day' : 'Total'}
          </span>
          <span className="text-xl font-bold tabular-nums" style={{ color: accentText }}>
            ₦{totalAmount.toLocaleString()}
          </span>
        </div>
      </aside>

      <div className="space-y-5 lg:col-start-1 lg:row-start-1">
      {err && (
        <div
          role="alert"
          className={`rounded-xl px-4 py-3 border ${isDark ? 'bg-red-500/10 border-red-500/20' : 'bg-red-50 border-red-200'}`}
        >
          <p className={`text-sm ${isDark ? 'text-red-300' : 'text-red-700'}`}>{err}</p>
        </div>
      )}

      <h2 className={`px-1 ${sectionLabel}`}>Payment method</h2>

      <div
        role="group"
        aria-label="Payment method"
        className={`flex gap-2 p-1 rounded-full ${isDark ? 'bg-white/5 border border-white/10' : 'bg-zinc-100 border border-zinc-200'}`}
      >
        <button
          type="button"
          onClick={() => setPaymentMethod('offline')}
          aria-pressed={paymentMethod === 'offline'}
          className={`flex-1 py-2.5 text-xs font-bold rounded-full transition-all ${
            paymentMethod === 'offline'
              ? ''
              : isDark
                ? 'text-zinc-400 hover:text-zinc-200'
                : 'text-zinc-600 hover:text-zinc-900'
          }`}
          style={paymentMethod === 'offline' ? { backgroundColor: accent, color: accentFillText } : undefined}
        >
          Bank Transfer
        </button>
        <button
          type="button"
          onClick={() => setPaymentMethod('paystack')}
          aria-pressed={paymentMethod === 'paystack'}
          className={`flex-1 py-2.5 text-xs font-bold rounded-full transition-all ${
            paymentMethod === 'paystack'
              ? ''
              : isDark
                ? 'text-zinc-400 hover:text-zinc-200'
                : 'text-zinc-600 hover:text-zinc-900'
          }`}
          style={paymentMethod === 'paystack' ? { backgroundColor: accent, color: accentFillText } : undefined}
        >
          Pay with Card
        </button>
      </div>

      {paymentMethod === 'offline' && (
        <div className={`p-5 rounded-2xl ${cardBg} border ${cardBorder} space-y-5`}>
          <div>
            <h4 className={`${sectionLabel} mb-3`}>Transfer Details</h4>

            <div className="space-y-2">
              <div className={`flex justify-between items-center gap-4 border-b pb-2 ${dividerBorder}`}>
                <span className={`text-xs ${textMuted}`}>Bank Name:</span>
                <span className={`text-xs font-bold text-right ${textSecondary}`}>{displayBankName}</span>
              </div>
              <div className={`flex justify-between items-center gap-4 border-b pb-2 ${dividerBorder}`}>
                <span className={`text-xs ${textMuted}`}>Account Name:</span>
                <span className={`text-xs font-bold text-right ${textSecondary}`}>{displayAccountName}</span>
              </div>
              <div className="flex justify-between items-center gap-4 pb-1">
                <span className={`text-xs ${textMuted}`}>Account Number:</span>
                <span className={`text-xs font-bold font-mono ${textSecondary}`}>{displayAccountNumber}</span>
              </div>
            </div>
          </div>

          <div>
             <label htmlFor="payment-receipt" className={labelStyle}>Upload Payment Receipt</label>
             <div className="flex gap-3">
                <button
                  id="payment-receipt"
                  type="button"
                  onClick={handleProofUpload}
                  aria-describedby={proofImage ? undefined : 'payment-receipt-hint'}
                  className={`flex-1 py-3 border-2 border-dashed rounded-xl text-xs font-bold transition-opacity hover:opacity-75 flex items-center justify-center gap-2 ${textSecondary}`}
                  style={{ borderColor: accent + '55' }}
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                  {proofImage ? 'Change Screenshot' : 'Upload Screenshot'}
                </button>
                {proofImage && (
                  <div className={`relative w-12 h-12 rounded-lg overflow-hidden border shrink-0 ${imgBorder}`}>
                    <img src={proofImage} alt="Payment receipt proof" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setProofImage('')}
                      className="absolute top-0 right-0 flex h-5 w-5 items-center justify-center bg-red-600 text-white"
                      aria-label="Remove payment receipt"
                    >
                      <XIcon className="w-3 h-3" />
                    </button>
                  </div>
                )}
             </div>
             {!proofImage && <p id="payment-receipt-hint" className={`text-[10px] ${textDim} mt-2`}>Screenshot required to confirm booking.</p>}
          </div>
        </div>
      )}

      <div className={`p-5 sm:p-6 rounded-2xl ${cardBg} border ${cardBorder} space-y-5`} style={{ borderColor: `${accent}26` }}>
        <h3 className={sectionLabel}>Your details</h3>

        {isRental && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="rental-start" className={labelStyle}>Pick-up Date</label>
              <input
                id="rental-start"
                required
                type="date"
                value={rentalStart}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  setRentalStart(nextStart);
                  // A return date on or before the new pick-up date is invalid.
                  if (rentalEnd && nextStart && rentalEnd <= nextStart) setRentalEnd('');
                }}
                className={inputBase}
                style={{ colorScheme: isDark ? 'dark' : 'light' }}
              />
            </div>
            <div>
              <label htmlFor="rental-end" className={labelStyle}>Return Date</label>
              <input id="rental-end" required type="date" value={rentalEnd} min={rentalStart || undefined} onChange={(e) => setRentalEnd(e.target.value)} className={inputBase} style={{ colorScheme: isDark ? 'dark' : 'light' }} />
            </div>
          </div>
        )}

        {isSale && (
           <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="viewing-date" className={labelStyle}>Viewing Date</label>
              <input id="viewing-date" required type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputBase} style={{ colorScheme: isDark ? 'dark' : 'light' }} />
            </div>
            <div>
              <label htmlFor="viewing-time" className={labelStyle}>Time</label>
              <input id="viewing-time" required type="time" value={time} onChange={(e) => setTime(e.target.value)} className={inputBase} style={{ colorScheme: isDark ? 'dark' : 'light' }} />
            </div>
          </div>
        )}

        {!isProduct && !isFood && !isCar && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="booking-date" className={labelStyle}>Date</label>
              <input id="booking-date" required type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputBase} style={{ colorScheme: isDark ? 'dark' : 'light' }} />
            </div>
            <div>
              <label htmlFor="booking-time" className={labelStyle}>Time</label>
              <input id="booking-time" required type="time" value={time} onChange={(e) => setTime(e.target.value)} className={inputBase} style={{ colorScheme: isDark ? 'dark' : 'light' }} />
            </div>
          </div>
        )}

        {(isProduct || isFood || isRental) && (
          <div>
            <label htmlFor="booking-address" className={labelStyle}>
              {isRental ? 'Pick-up / Delivery Location' : 'Delivery Address'}
            </label>
            <textarea id="booking-address" required placeholder="Enter full address" autoComplete="street-address" value={address} onChange={(e) => setAddress(e.target.value)} className={`${inputBase} h-24 resize-none`} />
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label htmlFor="customer-name" className={labelStyle}>Your Name</label>
            <input id="customer-name" required placeholder="Full name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={inputBase} />
          </div>
          <div>
            <label htmlFor="customer-email" className={labelStyle}>Email</label>
            <input id="customer-email" required type="email" placeholder="you@email.com" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputBase} />
          </div>
          <div>
            <label htmlFor="customer-phone" className={labelStyle}>Phone</label>
            <input id="customer-phone" required type="tel" placeholder="+234..." autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputBase} />
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={loading || offlineSubmitting || (paymentMethod === 'offline' && !proofImage)}
        aria-busy={loading || offlineSubmitting}
        className="w-full py-4 rounded-full text-sm font-bold tracking-wide transition-all duration-200 disabled:opacity-50 hover:brightness-110 active:scale-[0.98] shadow-sm"
        style={{ backgroundColor: accent, color: accentFillText }}
      >
        {(loading || offlineSubmitting) ? 'Processing...' :
         paymentMethod === 'offline' ? 'Submit Booking Request' :
         (isCar
          ? (isRental ? `Pay ₦${totalAmount.toLocaleString()}` : 'Book Viewing')
          : `Pay ₦${totalAmount.toLocaleString()}`
        )
        }
      </button>
      </div>
    </form>
  );
}