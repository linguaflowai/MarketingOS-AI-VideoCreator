import { de } from './de';
import { en } from './en';
import { vi } from './vi';
import { es } from './es';
import { fr } from './fr';
import { it } from './it';
import { pt } from './pt';
import { tr } from './tr';
import { ar } from './ar';
import { ru } from './ru';
import { ja } from './ja';
import { ko } from './ko';
import { zh } from './zh';
import { hi } from './hi';
import { id } from './id';
import { nl } from './nl';
import { pl } from './pl';
import { uk } from './uk';
import { th } from './th';
import { yue } from './yue';
import { tl } from './tl';
import { ms } from './ms';
import { sv } from './sv';
import { da } from './da';
import { no } from './no';
import { fi } from './fi';
import { el } from './el';
import { cs } from './cs';
import { hu } from './hu';
import { ro } from './ro';
import { hr } from './hr';
import { sr } from './sr';
import { sk } from './sk';
import { sl } from './sl';
import { bg } from './bg';
import { he } from './he';
import { fa } from './fa';
import { sw } from './sw';
import { bn } from './bn';
import { ur } from './ur';
import { ta } from './ta';
import { te } from './te';
import { pa } from './pa';
import { my } from './my';
import { km } from './km';
import { lo } from './lo';
import { si } from './si';
import { ne } from './ne';
import { mr } from './mr';
import { gu } from './gu';
import { kn } from './kn';
import { ml } from './ml';
import { ka } from './ka';
import { hy } from './hy';
import { az } from './az';
import { kk } from './kk';
import { uz } from './uz';
import { sq } from './sq';
import { bs } from './bs';
import { mk } from './mk';
import { is } from './is';
import { ga } from './ga';
import { cy } from './cy';
import { gd } from './gd';
import { ca } from './ca';
import { eu } from './eu';
import { gl } from './gl';
import { mt } from './mt';

export type TranslationDict = typeof de;

export const TRANSLATIONS: Record<string, TranslationDict> = {
  de, en, vi, es, fr, it, pt, tr, ar, ru,
  ja, ko, zh, hi, id, nl, pl, uk, th, yue,
  tl, ms, sv, da, no, fi, el, cs, hu, ro,
  hr, sr, sk, sl, bg, he, fa, sw, bn, ur,
  ta, te, pa, my, km, lo, si, ne, mr, gu,
  kn, ml, ka, hy, az, kk, uz, sq, bs, mk,
  is, ga, cy, gd, ca, eu, gl, mt,
};
