-- Five9 local ads - Phase 0 (admin-sold)
-- Run in the Supabase SQL editor or via `supabase db push`.
-- Idempotent: safe to re-run.

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────────────────────────────────────
-- Helpers
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.set_ad_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Businesses: location columns, ad-free state, admin kill-switch stays ads_enabled
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.businesses add column if not exists state text;
alter table public.businesses add column if not exists city text;
alter table public.businesses add column if not exists ad_free_until timestamptz;

-- Backfill state/city from the free-text `location` (only rows with no state
-- yet, and only unambiguous matches). State and city names are matched on
-- word boundaries so "Nigeria" never matches "Niger" and "Alimosho" never
-- matches "Imo". When several names match, the longest one wins.
with states(state_name) as (
  values
    ('Abia'),
    ('Adamawa'),
    ('Akwa Ibom'),
    ('Anambra'),
    ('Bauchi'),
    ('Bayelsa'),
    ('Benue'),
    ('Borno'),
    ('Cross River'),
    ('Delta'),
    ('Ebonyi'),
    ('Edo'),
    ('Ekiti'),
    ('Enugu'),
    ('FCT'),
    ('Gombe'),
    ('Imo'),
    ('Jigawa'),
    ('Kaduna'),
    ('Kano'),
    ('Katsina'),
    ('Kebbi'),
    ('Kogi'),
    ('Kwara'),
    ('Lagos'),
    ('Nasarawa'),
    ('Niger'),
    ('Ogun'),
    ('Ondo'),
    ('Osun'),
    ('Oyo'),
    ('Plateau'),
    ('Rivers'),
    ('Sokoto'),
    ('Taraba'),
    ('Yobe'),
    ('Zamfara')
),
city_list(state_name, city_name, city_pattern) as (
  values
    ('Abia', 'Aba', '\mAba\M'),
    ('Abia', 'Umuahia', '\mUmuahia\M'),
    ('Abia', 'Arochukwu', '\mArochukwu\M'),
    ('Abia', 'Bende', '\mBende\M'),
    ('Abia', 'Ohafia', '\mOhafia\M'),
    ('Abia', 'Isuikwuato', '\mIsuikwuato\M'),
    ('Abia', 'Osisioma', '\mOsisioma\M'),
    ('Abia', 'Aba North', '\mAba North\M'),
    ('Abia', 'Aba South', '\mAba South\M'),
    ('Abia', 'Ugwunagbo', '\mUgwunagbo\M'),
    ('Adamawa', 'Yola', '\mYola\M'),
    ('Adamawa', 'Mubi', '\mMubi\M'),
    ('Adamawa', 'Jimeta', '\mJimeta\M'),
    ('Adamawa', 'Numan', '\mNuman\M'),
    ('Adamawa', 'Ganye', '\mGanye\M'),
    ('Adamawa', 'Michika', '\mMichika\M'),
    ('Adamawa', 'Hong', '\mHong\M'),
    ('Adamawa', 'Gombi', '\mGombi\M'),
    ('Adamawa', 'Maiha', '\mMaiha\M'),
    ('Adamawa', 'Song', '\mSong\M'),
    ('Akwa Ibom', 'Uyo', '\mUyo\M'),
    ('Akwa Ibom', 'Eket', '\mEket\M'),
    ('Akwa Ibom', 'Ikot Ekpene', '\mIkot Ekpene\M'),
    ('Akwa Ibom', 'Oron', '\mOron\M'),
    ('Akwa Ibom', 'Abak', '\mAbak\M'),
    ('Akwa Ibom', 'Itu', '\mItu\M'),
    ('Akwa Ibom', 'Ikot Abasi', '\mIkot Abasi\M'),
    ('Akwa Ibom', 'Etinan', '\mEtinan\M'),
    ('Akwa Ibom', 'Mkpat Enin', '\mMkpat Enin\M'),
    ('Akwa Ibom', 'Ini', '\mIni\M'),
    ('Anambra', 'Awka', '\mAwka\M'),
    ('Anambra', 'Onitsha', '\mOnitsha\M'),
    ('Anambra', 'Nnewi', '\mNnewi\M'),
    ('Anambra', 'Ekwulobia', '\mEkwulobia\M'),
    ('Anambra', 'Ihiala', '\mIhiala\M'),
    ('Anambra', 'Atani', '\mAtani\M'),
    ('Anambra', 'Obosi', '\mObosi\M'),
    ('Anambra', 'Ogidi', '\mOgidi\M'),
    ('Anambra', 'Umunze', '\mUmunze\M'),
    ('Anambra', 'Ozubulu', '\mOzubulu\M'),
    ('Bauchi', 'Bauchi', '\mBauchi\M'),
    ('Bauchi', 'Azare', '\mAzare\M'),
    ('Bauchi', 'Misau', '\mMisau\M'),
    ('Bauchi', 'Tafawa Balewa', '\mTafawa Balewa\M'),
    ('Bauchi', 'Ningi', '\mNingi\M'),
    ('Bauchi', 'Dass', '\mDass\M'),
    ('Bauchi', 'Toro', '\mToro\M'),
    ('Bauchi', 'Katagum', '\mKatagum\M'),
    ('Bauchi', 'Jama''are', '\mJama''are\M'),
    ('Bauchi', 'Alkaleri', '\mAlkaleri\M'),
    ('Bayelsa', 'Yenagoa', '\mYenagoa\M'),
    ('Bayelsa', 'Ogbia', '\mOgbia\M'),
    ('Bayelsa', 'Sagbama', '\mSagbama\M'),
    ('Bayelsa', 'Brass', '\mBrass\M'),
    ('Bayelsa', 'Nembe', '\mNembe\M'),
    ('Bayelsa', 'Amassoma', '\mAmassoma\M'),
    ('Bayelsa', 'Kaiama', '\mKaiama\M'),
    ('Bayelsa', 'Otueke', '\mOtueke\M'),
    ('Bayelsa', 'Twon-Brass', '\mTwon-Brass\M'),
    ('Bayelsa', 'Ekeremor', '\mEkeremor\M'),
    ('Benue', 'Makurdi', '\mMakurdi\M'),
    ('Benue', 'Gboko', '\mGboko\M'),
    ('Benue', 'Otukpo', '\mOtukpo\M'),
    ('Benue', 'Katsina-Ala', '\mKatsina-Ala\M'),
    ('Benue', 'Vandeikya', '\mVandeikya\M'),
    ('Benue', 'Adikpo', '\mAdikpo\M'),
    ('Benue', 'Aliade', '\mAliade\M'),
    ('Benue', 'Zaki Biam', '\mZaki Biam\M'),
    ('Benue', 'Oju', '\mOju\M'),
    ('Benue', 'Apa', '\mApa\M'),
    ('Borno', 'Maiduguri', '\mMaiduguri\M'),
    ('Borno', 'Biu', '\mBiu\M'),
    ('Borno', 'Bama', '\mBama\M'),
    ('Borno', 'Damboa', '\mDamboa\M'),
    ('Borno', 'Gwoza', '\mGwoza\M'),
    ('Borno', 'Monguno', '\mMonguno\M'),
    ('Borno', 'Kukawa', '\mKukawa\M'),
    ('Borno', 'Konduga', '\mKonduga\M'),
    ('Borno', 'Dikwa', '\mDikwa\M'),
    ('Borno', 'Askira', '\mAskira\M'),
    ('Cross River', 'Calabar', '\mCalabar\M'),
    ('Cross River', 'Ugep', '\mUgep\M'),
    ('Cross River', 'Ikom', '\mIkom\M'),
    ('Cross River', 'Obudu', '\mObudu\M'),
    ('Cross River', 'Ogoja', '\mOgoja\M'),
    ('Cross River', 'Akamkpa', '\mAkamkpa\M'),
    ('Cross River', 'Obubra', '\mObubra\M'),
    ('Cross River', 'Yakurr', '\mYakurr\M'),
    ('Cross River', 'Biase', '\mBiase\M'),
    ('Cross River', 'Bekwarra', '\mBekwarra\M'),
    ('Delta', 'Asaba', '\mAsaba\M'),
    ('Delta', 'Warri', '\mWarri\M'),
    ('Delta', 'Sapele', '\mSapele\M'),
    ('Delta', 'Ughelli', '\mUghelli\M'),
    ('Delta', 'Agbor', '\mAgbor\M'),
    ('Delta', 'Effurun', '\mEffurun\M'),
    ('Delta', 'Kwale', '\mKwale\M'),
    ('Delta', 'Oghara', '\mOghara\M'),
    ('Delta', 'Ozoro', '\mOzoro\M'),
    ('Delta', 'Koko', '\mKoko\M'),
    ('Ebonyi', 'Abakaliki', '\mAbakaliki\M'),
    ('Ebonyi', 'Afikpo', '\mAfikpo\M'),
    ('Ebonyi', 'Onueke', '\mOnueke\M'),
    ('Ebonyi', 'Ishieke', '\mIshieke\M'),
    ('Ebonyi', 'Uburu', '\mUburu\M'),
    ('Ebonyi', 'Ikwo', '\mIkwo\M'),
    ('Ebonyi', 'Ezza', '\mEzza\M'),
    ('Ebonyi', 'Izzi', '\mIzzi\M'),
    ('Ebonyi', 'Ohaukwu', '\mOhaukwu\M'),
    ('Ebonyi', 'Ivo', '\mIvo\M'),
    ('Edo', 'Benin City', '\mBenin City\M'),
    ('Edo', 'Auchi', '\mAuchi\M'),
    ('Edo', 'Ekpoma', '\mEkpoma\M'),
    ('Edo', 'Uromi', '\mUromi\M'),
    ('Edo', 'Ubiaja', '\mUbiaja\M'),
    ('Edo', 'Igarra', '\mIgarra\M'),
    ('Edo', 'Fugar', '\mFugar\M'),
    ('Edo', 'Sabongida-Ora', '\mSabongida-Ora\M'),
    ('Edo', 'Abudu', '\mAbudu\M'),
    ('Edo', 'Iguobazuwa', '\mIguobazuwa\M'),
    ('Ekiti', 'Ado-Ekiti', '\mAdo-Ekiti\M'),
    ('Ekiti', 'Ikere-Ekiti', '\mIkere-Ekiti\M'),
    ('Ekiti', 'Ijero-Ekiti', '\mIjero-Ekiti\M'),
    ('Ekiti', 'Oye-Ekiti', '\mOye-Ekiti\M'),
    ('Ekiti', 'Ikole-Ekiti', '\mIkole-Ekiti\M'),
    ('Ekiti', 'Ise-Ekiti', '\mIse-Ekiti\M'),
    ('Ekiti', 'Emure-Ekiti', '\mEmure-Ekiti\M'),
    ('Ekiti', 'Aramoko-Ekiti', '\mAramoko-Ekiti\M'),
    ('Ekiti', 'Efon-Alaaye', '\mEfon-Alaaye\M'),
    ('Ekiti', 'Otun-Ekiti', '\mOtun-Ekiti\M'),
    ('Enugu', 'Enugu', '\mEnugu\M'),
    ('Enugu', 'Nsukka', '\mNsukka\M'),
    ('Enugu', 'Oji River', '\mOji River\M'),
    ('Enugu', 'Awgu', '\mAwgu\M'),
    ('Enugu', 'Udi', '\mUdi\M'),
    ('Enugu', 'Agbani', '\mAgbani\M'),
    ('Enugu', 'Nike Lake', '\mNike Lake\M'),
    ('Enugu', '9th Mile', '\m9th Mile\M'),
    ('Enugu', 'Amokwe', '\mAmokwe\M'),
    ('Enugu', 'Obollo-Afor', '\mObollo-Afor\M'),
    ('FCT', 'Abuja', '\mAbuja\M'),
    ('FCT', 'Gwagwalada', '\mGwagwalada\M'),
    ('FCT', 'Kuje', '\mKuje\M'),
    ('FCT', 'Bwari', '\mBwari\M'),
    ('FCT', 'Abaji', '\mAbaji\M'),
    ('FCT', 'Kwali', '\mKwali\M'),
    ('FCT', 'Gwarinpa', '\mGwarinpa\M'),
    ('FCT', 'Wuse', '\mWuse\M'),
    ('FCT', 'Maitama', '\mMaitama\M'),
    ('FCT', 'Lugbe', '\mLugbe\M'),
    ('FCT', 'Karu', '\mKaru\M'),
    ('FCT', 'Jikwoyi', '\mJikwoyi\M'),
    ('Gombe', 'Gombe', '\mGombe\M'),
    ('Gombe', 'Kaltungo', '\mKaltungo\M'),
    ('Gombe', 'Bajoga', '\mBajoga\M'),
    ('Gombe', 'Dukku', '\mDukku\M'),
    ('Gombe', 'Billiri', '\mBilliri\M'),
    ('Gombe', 'Ashaka', '\mAshaka\M'),
    ('Gombe', 'Deba', '\mDeba\M'),
    ('Gombe', 'Kumo', '\mKumo\M'),
    ('Gombe', 'Funakaye', '\mFunakaye\M'),
    ('Gombe', 'Nafada', '\mNafada\M'),
    ('Imo', 'Owerri', '\mOwerri\M'),
    ('Imo', 'Orlu', '\mOrlu\M'),
    ('Imo', 'Okigwe', '\mOkigwe\M'),
    ('Imo', 'Mbaise', '\mMbaise\M'),
    ('Imo', 'Oguta', '\mOguta\M'),
    ('Imo', 'Nkwerre', '\mNkwerre\M'),
    ('Imo', 'Awo-Omamma', '\mAwo-Omamma\M'),
    ('Imo', 'Ehime Mbano', '\mEhime Mbano\M'),
    ('Imo', 'Ideato', '\mIdeato\M'),
    ('Imo', 'Obowo', '\mObowo\M'),
    ('Jigawa', 'Dutse', '\mDutse\M'),
    ('Jigawa', 'Hadejia', '\mHadejia\M'),
    ('Jigawa', 'Gumel', '\mGumel\M'),
    ('Jigawa', 'Birnin Kudu', '\mBirnin Kudu\M'),
    ('Jigawa', 'Kazaure', '\mKazaure\M'),
    ('Jigawa', 'Ringim', '\mRingim\M'),
    ('Jigawa', 'Babura', '\mBabura\M'),
    ('Jigawa', 'Mallam Madori', '\mMallam Madori\M'),
    ('Jigawa', 'Kafin Hausa', '\mKafin Hausa\M'),
    ('Jigawa', 'Jahun', '\mJahun\M'),
    ('Kaduna', 'Kaduna', '\mKaduna\M'),
    ('Kaduna', 'Zaria', '\mZaria\M'),
    ('Kaduna', 'Kafanchan', '\mKafanchan\M'),
    ('Kaduna', 'Kachia', '\mKachia\M'),
    ('Kaduna', 'Birnin Gwari', '\mBirnin Gwari\M'),
    ('Kaduna', 'Saminaka', '\mSaminaka\M'),
    ('Kaduna', 'Kagoro', '\mKagoro\M'),
    ('Kaduna', 'Zonkwa', '\mZonkwa\M'),
    ('Kaduna', 'Ikara', '\mIkara\M'),
    ('Kaduna', 'Kajuru', '\mKajuru\M'),
    ('Kano', 'Kano', '\mKano\M'),
    ('Kano', 'Wudil', '\mWudil\M'),
    ('Kano', 'Rano', '\mRano\M'),
    ('Kano', 'Gwarzo', '\mGwarzo\M'),
    ('Kano', 'Bichi', '\mBichi\M'),
    ('Kano', 'Dambatta', '\mDambatta\M'),
    ('Kano', 'Kura', '\mKura\M'),
    ('Kano', 'Karaye', '\mKaraye\M'),
    ('Kano', 'Rogo', '\mRogo\M'),
    ('Kano', 'Sumaila', '\mSumaila\M'),
    ('Katsina', 'Katsina', '\mKatsina\M'),
    ('Katsina', 'Funtua', '\mFuntua\M'),
    ('Katsina', 'Daura', '\mDaura\M'),
    ('Katsina', 'Dutsin-Ma', '\mDutsin-Ma\M'),
    ('Katsina', 'Malumfashi', '\mMalumfashi\M'),
    ('Katsina', 'Kankia', '\mKankia\M'),
    ('Katsina', 'Kafur', '\mKafur\M'),
    ('Katsina', 'Bakori', '\mBakori\M'),
    ('Katsina', 'Danja', '\mDanja\M'),
    ('Katsina', 'Mani', '\mMani\M'),
    ('Kebbi', 'Birnin Kebbi', '\mBirnin Kebbi\M'),
    ('Kebbi', 'Argungu', '\mArgungu\M'),
    ('Kebbi', 'Yauri', '\mYauri\M'),
    ('Kebbi', 'Zuru', '\mZuru\M'),
    ('Kebbi', 'Jega', '\mJega\M'),
    ('Kebbi', 'Kamba', '\mKamba\M'),
    ('Kebbi', 'Bagudo', '\mBagudo\M'),
    ('Kebbi', 'Bunza', '\mBunza\M'),
    ('Kebbi', 'Fakai', '\mFakai\M'),
    ('Kebbi', 'Shanga', '\mShanga\M'),
    ('Kogi', 'Lokoja', '\mLokoja\M'),
    ('Kogi', 'Okene', '\mOkene\M'),
    ('Kogi', 'Idah', '\mIdah\M'),
    ('Kogi', 'Kabba', '\mKabba\M'),
    ('Kogi', 'Ankpa', '\mAnkpa\M'),
    ('Kogi', 'Ajaokuta', '\mAjaokuta\M'),
    ('Kogi', 'Dekina', '\mDekina\M'),
    ('Kogi', 'Ogori', '\mOgori\M'),
    ('Kogi', 'Isanlu', '\mIsanlu\M'),
    ('Kogi', 'Koton-Karfe', '\mKoton-Karfe\M'),
    ('Kwara', 'Ilorin', '\mIlorin\M'),
    ('Kwara', 'Offa', '\mOffa\M'),
    ('Kwara', 'Omu-Aran', '\mOmu-Aran\M'),
    ('Kwara', 'Jebba', '\mJebba\M'),
    ('Kwara', 'Kaiama', '\mKaiama\M'),
    ('Kwara', 'Igbaja', '\mIgbaja\M'),
    ('Kwara', 'Lafiagi', '\mLafiagi\M'),
    ('Kwara', 'Patigi', '\mPatigi\M'),
    ('Kwara', 'Share', '\mShare\M'),
    ('Kwara', 'Afon', '\mAfon\M'),
    ('Lagos', 'Ikeja', '\mIkeja\M'),
    ('Lagos', 'Lagos Island', '\mLagos Island\M'),
    ('Lagos', 'Lekki', '\mLekki\M'),
    ('Lagos', 'Victoria Island', '\mVictoria Island\M'),
    ('Lagos', 'Ikoyi', '\mIkoyi\M'),
    ('Lagos', 'Yaba', '\mYaba\M'),
    ('Lagos', 'Surulere', '\mSurulere\M'),
    ('Lagos', 'Ikorodu', '\mIkorodu\M'),
    ('Lagos', 'Badagry', '\mBadagry\M'),
    ('Lagos', 'Epe', '\mEpe\M'),
    ('Lagos', 'Agege', '\mAgege\M'),
    ('Lagos', 'Alimosho', '\mAlimosho\M'),
    ('Lagos', 'Amuwo-Odofin', '\mAmuwo-Odofin\M'),
    ('Lagos', 'Apapa', '\mApapa\M'),
    ('Lagos', 'Oshodi', '\mOshodi\M'),
    ('Lagos', 'Mushin', '\mMushin\M'),
    ('Lagos', 'Kosofe', '\mKosofe\M'),
    ('Lagos', 'Ojo', '\mOjo\M'),
    ('Lagos', 'Ifako-Ijaiye', '\mIfako-Ijaiye\M'),
    ('Lagos', 'Somolu', '\mSomolu\M'),
    ('Lagos', 'Ibeju-Lekki', '\mIbeju-Lekki\M'),
    ('Lagos', 'Ajah', '\mAjah\M'),
    ('Lagos', 'Festac', '\mFestac\M'),
    ('Lagos', 'Maryland', '\mMaryland\M'),
    ('Lagos', 'Gbagada', '\mGbagada\M'),
    ('Lagos', 'Ogba', '\mOgba\M'),
    ('Lagos', 'Berger', '\mBerger\M'),
    ('Lagos', 'Ketu', '\mKetu\M'),
    ('Lagos', 'Ojota', '\mOjota\M'),
    ('Lagos', 'Iju', '\mIju\M'),
    ('Nasarawa', 'Lafia', '\mLafia\M'),
    ('Nasarawa', 'Keffi', '\mKeffi\M'),
    ('Nasarawa', 'Akwanga', '\mAkwanga\M'),
    ('Nasarawa', 'Nasarawa', '\mNasarawa\M'),
    ('Nasarawa', 'Doma', '\mDoma\M'),
    ('Nasarawa', 'Wamba', '\mWamba\M'),
    ('Nasarawa', 'Karu', '\mKaru\M'),
    ('Nasarawa', 'Uke', '\mUke\M'),
    ('Nasarawa', 'Obi', '\mObi\M'),
    ('Nasarawa', 'Toto', '\mToto\M'),
    ('Niger', 'Minna', '\mMinna\M'),
    ('Niger', 'Bida', '\mBida\M'),
    ('Niger', 'Suleja', '\mSuleja\M'),
    ('Niger', 'Kontagora', '\mKontagora\M'),
    ('Niger', 'Lapai', '\mLapai\M'),
    ('Niger', 'Mokwa', '\mMokwa\M'),
    ('Niger', 'Zungeru', '\mZungeru\M'),
    ('Niger', 'Kuta', '\mKuta\M'),
    ('Niger', 'Agaie', '\mAgaie\M'),
    ('Niger', 'Wushishi', '\mWushishi\M'),
    ('Ogun', 'Abeokuta', '\mAbeokuta\M'),
    ('Ogun', 'Sagamu', '\mSagamu\M'),
    ('Ogun', 'Ijebu-Ode', '\mIjebu-Ode\M'),
    ('Ogun', 'Ota', '\mOta\M'),
    ('Ogun', 'Ilaro', '\mIlaro\M'),
    ('Ogun', 'Mowe', '\mMowe\M'),
    ('Ogun', 'Ibafo', '\mIbafo\M'),
    ('Ogun', 'Owode', '\mOwode\M'),
    ('Ogun', 'Isara', '\mIsara\M'),
    ('Ogun', 'Ayetoro', '\mAyetoro\M'),
    ('Ogun', 'Ago-Iwoye', '\mAgo-Iwoye\M'),
    ('Ogun', 'Odogbolu', '\mOdogbolu\M'),
    ('Ondo', 'Akure', '\mAkure\M'),
    ('Ondo', 'Ondo', '\mOndo\M'),
    ('Ondo', 'Owo', '\mOwo\M'),
    ('Ondo', 'Ikare', '\mIkare\M'),
    ('Ondo', 'Oka-Akoko', '\mOka-Akoko\M'),
    ('Ondo', 'Okitipupa', '\mOkitipupa\M'),
    ('Ondo', 'Ile-Oluji', '\mIle-Oluji\M'),
    ('Ondo', 'Ore', '\mOre\M'),
    ('Ondo', 'Idanre', '\mIdanre\M'),
    ('Ondo', 'Igbokoda', '\mIgbokoda\M'),
    ('Ondo', 'Akungba', '\mAkungba\M'),
    ('Osun', 'Osogbo', '\mOsogbo\M'),
    ('Osun', 'Ile-Ife', '\mIle-Ife\M'),
    ('Osun', 'Ilesa', '\mIlesa\M'),
    ('Osun', 'Ede', '\mEde\M'),
    ('Osun', 'Iwo', '\mIwo\M'),
    ('Osun', 'Ikirun', '\mIkirun\M'),
    ('Osun', 'Ila-Orangun', '\mIla-Orangun\M'),
    ('Osun', 'Ipetumodu', '\mIpetumodu\M'),
    ('Osun', 'Gbongan', '\mGbongan\M'),
    ('Osun', 'Okuku', '\mOkuku\M'),
    ('Osun', 'Ilobu', '\mIlobu\M'),
    ('Oyo', 'Ibadan', '\mIbadan\M'),
    ('Oyo', 'Ogbomoso', '\mOgbomoso\M'),
    ('Oyo', 'Oyo', '\mOyo\M'),
    ('Oyo', 'Iseyin', '\mIseyin\M'),
    ('Oyo', 'Saki', '\mSaki\M'),
    ('Oyo', 'Eruwa', '\mEruwa\M'),
    ('Oyo', 'Igboho', '\mIgboho\M'),
    ('Oyo', 'Kishi', '\mKishi\M'),
    ('Oyo', 'Ogbomoso North', '\mOgbomoso North\M'),
    ('Oyo', 'Iyana-Offa', '\mIyana-Offa\M'),
    ('Oyo', 'Awe', '\mAwe\M'),
    ('Oyo', 'Lanlate', '\mLanlate\M'),
    ('Plateau', 'Jos', '\mJos\M'),
    ('Plateau', 'Bukuru', '\mBukuru\M'),
    ('Plateau', 'Pankshin', '\mPankshin\M'),
    ('Plateau', 'Vom', '\mVom\M'),
    ('Plateau', 'Barkin Ladi', '\mBarkin Ladi\M'),
    ('Plateau', 'Shendam', '\mShendam\M'),
    ('Plateau', 'Mangu', '\mMangu\M'),
    ('Plateau', 'Kafanchan', '\mKafanchan\M'),
    ('Plateau', 'Langtang', '\mLangtang\M'),
    ('Plateau', 'Rukuba', '\mRukuba\M'),
    ('Rivers', 'Port Harcourt', '\mPort Harcourt\M'),
    ('Rivers', 'Obio-Akpor', '\mObio-Akpor\M'),
    ('Rivers', 'Bonny', '\mBonny\M'),
    ('Rivers', 'Eleme', '\mEleme\M'),
    ('Rivers', 'Okrika', '\mOkrika\M'),
    ('Rivers', 'Oyigbo', '\mOyigbo\M'),
    ('Rivers', 'Degema', '\mDegema\M'),
    ('Rivers', 'Ahoada', '\mAhoada\M'),
    ('Rivers', 'Omoku', '\mOmoku\M'),
    ('Rivers', 'Buguma', '\mBuguma\M'),
    ('Rivers', 'Ikwerre', '\mIkwerre\M'),
    ('Rivers', 'Emohua', '\mEmohua\M'),
    ('Sokoto', 'Sokoto', '\mSokoto\M'),
    ('Sokoto', 'Wurno', '\mWurno\M'),
    ('Sokoto', 'Gwadabawa', '\mGwadabawa\M'),
    ('Sokoto', 'Illela', '\mIllela\M'),
    ('Sokoto', 'Tambuwal', '\mTambuwal\M'),
    ('Sokoto', 'Bodinga', '\mBodinga\M'),
    ('Sokoto', 'Yabo', '\mYabo\M'),
    ('Sokoto', 'Shagari', '\mShagari\M'),
    ('Sokoto', 'Kware', '\mKware\M'),
    ('Sokoto', 'Goronyo', '\mGoronyo\M'),
    ('Taraba', 'Jalingo', '\mJalingo\M'),
    ('Taraba', 'Wukari', '\mWukari\M'),
    ('Taraba', 'Bali', '\mBali\M'),
    ('Taraba', 'Gembu', '\mGembu\M'),
    ('Taraba', 'Takum', '\mTakum\M'),
    ('Taraba', 'Zing', '\mZing\M'),
    ('Taraba', 'Mutum Biyu', '\mMutum Biyu\M'),
    ('Taraba', 'Serti', '\mSerti\M'),
    ('Taraba', 'Karim Lamido', '\mKarim Lamido\M'),
    ('Taraba', 'Lau', '\mLau\M'),
    ('Yobe', 'Damaturu', '\mDamaturu\M'),
    ('Yobe', 'Potiskum', '\mPotiskum\M'),
    ('Yobe', 'Gashua', '\mGashua\M'),
    ('Yobe', 'Nguru', '\mNguru\M'),
    ('Yobe', 'Geidam', '\mGeidam\M'),
    ('Yobe', 'Bade', '\mBade\M'),
    ('Yobe', 'Fika', '\mFika\M'),
    ('Yobe', 'Nangere', '\mNangere\M'),
    ('Yobe', 'Jakusko', '\mJakusko\M'),
    ('Yobe', 'Yusufari', '\mYusufari\M'),
    ('Zamfara', 'Gusau', '\mGusau\M'),
    ('Zamfara', 'Kaura Namoda', '\mKaura Namoda\M'),
    ('Zamfara', 'Talata Mafara', '\mTalata Mafara\M'),
    ('Zamfara', 'Anka', '\mAnka\M'),
    ('Zamfara', 'Bakura', '\mBakura\M'),
    ('Zamfara', 'Shinkafi', '\mShinkafi\M'),
    ('Zamfara', 'Zurmi', '\mZurmi\M'),
    ('Zamfara', 'Maru', '\mMaru\M'),
    ('Zamfara', 'Bungudu', '\mBungudu\M'),
    ('Zamfara', 'Tsafe', '\mTsafe\M')
),
state_matches as (
  select distinct on (b.id)
         b.id,
         s.state_name
    from public.businesses b
    join states s
      on b.location ~* ('\m' || s.state_name || '\M')
   where b.state is null
     and b.location is not null
     and btrim(b.location) <> ''
   order by b.id, length(s.state_name) desc, s.state_name
),
city_matches as (
  select distinct on (sm.id)
         sm.id,
         c.city_name
    from state_matches sm
    join public.businesses b on b.id = sm.id
    join city_list c
      on c.state_name = sm.state_name
     and b.location ~* c.city_pattern
   order by sm.id, length(c.city_name) desc, c.city_name
)
update public.businesses b
   set state = sm.state_name,
       city = coalesce(b.city, cm.city_name)
  from state_matches sm
  left join city_matches cm on cm.id = sm.id
 where b.id = sm.id;

-- Legacy `ads_enabled = false` backfill lives further down, after
-- public.ad_free_orders has been created.

-- ─────────────────────────────────────────────────────────────────────────────
-- Ad packages (flat durations; prices set in admin, seeded at ₦0)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.ad_packages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  duration_days integer not null check (duration_days between 1 and 365),
  price_kobo integer not null default 0 check (price_kobo >= 0),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_ad_packages_updated_at on public.ad_packages;
create trigger trg_ad_packages_updated_at
  before update on public.ad_packages
  for each row execute function public.set_ad_updated_at();

insert into public.ad_packages (slug, name, duration_days, price_kobo, sort_order)
values
  ('7-days',  '7 Days',  7,  0, 1),
  ('14-days', '14 Days', 14, 0, 2),
  ('30-days', '30 Days', 30, 0, 3)
on conflict (slug) do nothing;

-- ─────────────────────────────────────────────────────────────────────────────
-- Advertiser accounts + OTP groundwork (self-serve login, Phase 1 portal)
--
-- NOTE: public.advertisers may already exist from the legacy local_ads admin
-- UI (columns: name, contact_email, contact_phone, logo_url, notes, active).
-- We keep those legacy columns so the old admin keeps working, and add the
-- self-serve columns alongside them. The legacy "name" column is relaxed to
-- nullable because the new OTP signup only knows the email address at first login.
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.advertisers (
  id uuid primary key default gen_random_uuid(),
  name text,
  contact_email text,
  contact_phone text,
  logo_url text,
  notes text,
  active boolean not null default true,
  email text,
  full_name text,
  phone text,
  company text,
  status text not null default 'active' check (status in ('active', 'suspended')),
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Upgrade a pre-existing legacy advertisers table in place.
alter table public.advertisers add column if not exists name text;
alter table public.advertisers add column if not exists contact_email text;
alter table public.advertisers add column if not exists contact_phone text;
alter table public.advertisers add column if not exists logo_url text;
alter table public.advertisers add column if not exists notes text;
alter table public.advertisers add column if not exists active boolean not null default true;
alter table public.advertisers add column if not exists email text;
alter table public.advertisers add column if not exists full_name text;
alter table public.advertisers add column if not exists phone text;
alter table public.advertisers add column if not exists company text;
alter table public.advertisers add column if not exists status text not null default 'active';
alter table public.advertisers add column if not exists last_login_at timestamptz;
alter table public.advertisers add column if not exists updated_at timestamptz not null default now();
alter table public.advertisers alter column name drop not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'advertisers_status_check'
       and conrelid = 'public.advertisers'::regclass
  ) then
    alter table public.advertisers
      add constraint advertisers_status_check check (status in ('active', 'suspended'));
  end if;
end $$;

-- Carry legacy contact_email values over to the new email column where safe
-- (skip blanks and duplicates so the unique index below cannot fail).
update public.advertisers a
   set email = lower(btrim(a.contact_email)),
       full_name = coalesce(a.full_name, a.name)
 where a.email is null
   and a.contact_email is not null
   and btrim(a.contact_email) <> ''
   and not exists (
     select 1 from public.advertisers b
      where b.id <> a.id
        and lower(btrim(coalesce(b.email, b.contact_email, ''))) = lower(btrim(a.contact_email))
   );

create unique index if not exists idx_advertisers_email_unique
  on public.advertisers (lower(email)) where email is not null;

drop trigger if exists trg_advertisers_updated_at on public.advertisers;
create trigger trg_advertisers_updated_at
  before update on public.advertisers
  for each row execute function public.set_ad_updated_at();

create table if not exists public.advertiser_otps (
  id bigserial primary key,
  email text not null,
  otp_hash text not null,
  purpose text not null default 'login' check (purpose in ('login')),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  attempts integer not null default 0,
  request_ip_hash text,
  created_at timestamptz not null default now()
);
create index if not exists idx_advertiser_otps_email_created
  on public.advertiser_otps (email, created_at desc);

-- ─────────────────────────────────────────────────────────────────────────────
-- Campaigns, creatives, restrictions
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  advertiser_id uuid references public.advertisers(id) on delete set null,
  name text not null,
  kind text not null default 'paid' check (kind in ('paid', 'house', 'legacy')),
  status text not null default 'draft'
    check (status in ('draft', 'pending_review', 'approved', 'active', 'paused', 'rejected', 'ended')),
  package_id uuid references public.ad_packages(id) on delete set null,
  package_name text,
  duration_days integer check (duration_days is null or duration_days between 1 and 365),
  price_kobo integer not null default 0 check (price_kobo >= 0),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'paid', 'comp', 'offline')),
  payment_method text check (payment_method is null or payment_method in ('offline', 'paystack', 'comp', 'legacy')),
  payment_reference text,
  starts_at timestamptz,
  ends_at timestamptz,
  -- { business_types: text[], states: text[], cities: { [state]: text[] },
  --   devices: ('mobile'|'desktop'|'tablet')[], days: int[] (0=Sun..6=Sat),
  --   start_minute: int|null, end_minute: int|null, pages: ('profile'|'property'|'booking')[] }
  targeting jsonb not null default '{}'::jsonb,
  max_impressions bigint check (max_impressions is null or max_impressions > 0),
  priority integer not null default 0,
  rejection_reason text,
  review_note text,
  created_by_admin boolean not null default false,
  created_by text,
  reviewed_by text,
  reviewed_at timestamptz,
  activated_at timestamptz,
  paused_at timestamptz,
  ended_at timestamptz,
  legacy_ad_id uuid unique references public.local_ads(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create index if not exists idx_ad_campaigns_serving
  on public.ad_campaigns (status, starts_at, ends_at);
create index if not exists idx_ad_campaigns_advertiser on public.ad_campaigns (advertiser_id);

drop trigger if exists trg_ad_campaigns_updated_at on public.ad_campaigns;
create trigger trg_ad_campaigns_updated_at
  before update on public.ad_campaigns
  for each row execute function public.set_ad_updated_at();

create table if not exists public.ad_creatives (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.ad_campaigns(id) on delete cascade,
  title varchar(60) not null check (char_length(btrim(title)) > 0),
  body varchar(120),
  cta_text varchar(20),
  image_url text,
  media_type text not null default 'image' check (media_type in ('image', 'video', 'none')),
  destination_type text not null default 'website'
    check (destination_type in ('website', 'whatsapp', 'phone', 'email', 'internal')),
  destination text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_ad_creatives_campaign on public.ad_creatives (campaign_id);

drop trigger if exists trg_ad_creatives_updated_at on public.ad_creatives;
create trigger trg_ad_creatives_updated_at
  before update on public.ad_creatives
  for each row execute function public.set_ad_updated_at();

create table if not exists public.ad_restrictions (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('keyword', 'domain')),
  value text not null,
  active boolean not null default true,
  note text,
  created_by text,
  created_at timestamptz not null default now()
);
create unique index if not exists idx_ad_restrictions_unique
  on public.ad_restrictions (type, lower(value));

-- ─────────────────────────────────────────────────────────────────────────────
-- Ad-free add-on / package order history (source of truth)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.ad_free_orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.businesses(id) on delete set null,
  business_slug text not null,
  product text not null default 'ad_free' check (product in ('ad_free', 'package')),
  campaign_id uuid references public.ad_campaigns(id) on delete set null,
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'offline', 'comp', 'failed', 'cancelled', 'revoked')),
  amount_kobo integer not null default 0 check (amount_kobo >= 0),
  duration_days integer not null default 30 check (duration_days between 1 and 3650),
  payment_method text check (payment_method is null or payment_method in ('paystack', 'offline', 'comp')),
  paystack_reference text unique,
  starts_at timestamptz,
  ends_at timestamptz,
  granted_by text,
  note text,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_ad_free_orders_business on public.ad_free_orders (business_id, created_at desc);

drop trigger if exists trg_ad_free_orders_updated_at on public.ad_free_orders;
create trigger trg_ad_free_orders_updated_at
  before update on public.ad_free_orders
  for each row execute function public.set_ad_updated_at();

-- Legacy `ads_enabled = false` meant "this business doesn't show ads".
-- That becomes an admin-granted 30-day ad-free window; ads_enabled stays as
-- the admin-only kill switch (false = render nothing at all, including house).
-- Runs AFTER public.ad_free_orders exists (that table is created above).
do $$
declare
  r record;
begin
  for r in
    select id, slug, coalesce(name, slug) as name
      from public.businesses
     where ads_enabled = false
       and (ad_free_until is null or ad_free_until <= now())
  loop
    insert into public.ad_free_orders
      (business_id, business_slug, product, status, amount_kobo, duration_days,
       payment_method, starts_at, ends_at, granted_by, note, processed_at)
    values
      (r.id, r.slug, 'ad_free', 'comp', 0, 30, 'comp',
       now(), now() + interval '30 days', 'migration',
       'Migrated from legacy ads_enabled=false', now());
  end loop;
end $$;

update public.businesses
   set ad_free_until = now() + interval '30 days',
       ads_enabled = true
 where ads_enabled = false
   and (ad_free_until is null or ad_free_until <= now());

-- Atomically extend a business's ad-free window (stacks on any remaining time).
create or replace function public.grant_ad_free(p_slug text, p_days integer)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_until timestamptz;
begin
  if p_days is null or p_days < 1 or p_days > 3650 then
    raise exception 'invalid ad-free duration';
  end if;

  update public.businesses
     set ad_free_until = greatest(coalesce(ad_free_until, now()), now()) + (p_days || ' days')::interval
   where slug = p_slug
  returning ad_free_until into v_until;

  if v_until is null then
    raise exception 'business not found';
  end if;

  return v_until;
end;
$$;

revoke all on function public.grant_ad_free(text, integer) from public, anon, authenticated;
grant execute on function public.grant_ad_free(text, integer) to service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- Events + daily rollups (no raw IPs; daily-salted IP+UA hashes only)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.ad_events (
  id bigserial primary key,
  campaign_id uuid not null references public.ad_campaigns(id) on delete cascade,
  creative_id uuid references public.ad_creatives(id) on delete set null,
  business_slug text,
  page_type text,
  placement text,
  event_type text not null check (event_type in ('impression', 'view', 'click')),
  event_day date not null default (now() at time zone 'utc')::date,
  occurred_at timestamptz not null default now(),
  device text,
  visitor_hash text,
  ip_hash text,
  dedupe_key text,
  metadata jsonb not null default '{}'::jsonb
);
create unique index if not exists idx_ad_events_dedupe
  on public.ad_events (dedupe_key) where dedupe_key is not null;
create index if not exists idx_ad_events_campaign_day
  on public.ad_events (campaign_id, event_day, event_type);
create index if not exists idx_ad_events_day on public.ad_events (event_day);

create table if not exists public.ad_stats_daily (
  campaign_id uuid not null references public.ad_campaigns(id) on delete cascade,
  day date not null,
  naive_impressions bigint not null default 0,
  viewable_impressions bigint not null default 0,
  clicks bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (campaign_id, day)
);

-- Recompute daily stats for a date window from raw events.
create or replace function public.rollup_ad_stats(p_from date, p_to date)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  insert into public.ad_stats_daily (campaign_id, day, naive_impressions, viewable_impressions, clicks, updated_at)
  select
    e.campaign_id,
    e.event_day,
    count(*) filter (where e.event_type = 'impression'),
    count(*) filter (where e.event_type = 'view'),
    count(*) filter (where e.event_type = 'click'),
    now()
  from public.ad_events e
  where e.event_day between p_from and p_to
  group by e.campaign_id, e.event_day
  on conflict (campaign_id, day) do update
    set naive_impressions = excluded.naive_impressions,
        viewable_impressions = excluded.viewable_impressions,
        clicks = excluded.clicks,
        updated_at = now();

  -- Days whose events were all pruned / never existed should read as zero, not stale.
  update public.ad_stats_daily s
     set naive_impressions = 0, viewable_impressions = 0, clicks = 0, updated_at = now()
   where s.day between p_from and p_to
     and not exists (
       select 1 from public.ad_events e
        where e.campaign_id = s.campaign_id and e.event_day = s.day
     );

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.rollup_ad_stats(date, date) from public, anon, authenticated;
grant execute on function public.rollup_ad_stats(date, date) to service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- Nightly job lock
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.job_runs (
  id bigserial primary key,
  job_name text not null,
  status text not null default 'running' check (status in ('running', 'success', 'failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  details jsonb not null default '{}'::jsonb,
  error text
);
create unique index if not exists idx_job_runs_running_lock
  on public.job_runs (job_name) where status = 'running';
create index if not exists idx_job_runs_job_started on public.job_runs (job_name, started_at desc);

-- ─────────────────────────────────────────────────────────────────────────────
-- Legacy local_ads → campaigns (kind='legacy')
-- ─────────────────────────────────────────────────────────────────────────────
insert into public.ad_campaigns (
  name, kind, status, payment_status, payment_method, starts_at, ends_at,
  priority, targeting, created_by_admin, legacy_ad_id, activated_at
)
select
  left('Legacy: ' || a.title, 120),
  'legacy',
  case when a.active and (a.ends_at is null or a.ends_at > now()) then 'active' else 'ended' end,
  'comp',
  'legacy',
  coalesce(a.starts_at, now()),
  a.ends_at,
  coalesce(a.priority, 0),
  case
    when coalesce(a.targeting_type, 'all') = 'business_type' and jsonb_typeof(a.targeting_values) = 'array'
      then jsonb_build_object('business_types', a.targeting_values)
    else '{}'::jsonb
  end,
  true,
  a.id,
  case when a.active and (a.ends_at is null or a.ends_at > now()) then now() else null end
from public.local_ads a
on conflict (legacy_ad_id) do nothing;

insert into public.ad_creatives (
  campaign_id, title, body, cta_text, image_url, destination_type, destination, active
)
select
  c.id,
  left(coalesce(nullif(btrim(a.title), ''), 'Partner offer'), 60),
  left(nullif(btrim(coalesce(a.body, '')), ''), 120),
  left(coalesce(nullif(btrim(a.cta_text), ''), 'Learn More'), 20),
  a.image_url,
  case
    when a.cta_url like 'http://%' or a.cta_url like 'https://%' then 'website'
    when a.cta_url like '/%' then 'internal'
    else 'website'
  end,
  a.cta_url,
  a.active
from public.ad_campaigns c
join public.local_ads a on a.id = c.legacy_ad_id
where not exists (select 1 from public.ad_creatives ac where ac.campaign_id = c.id);

-- ─────────────────────────────────────────────────────────────────────────────
-- House campaigns - "everybody gets a website" (always-on fallback pool)
-- ─────────────────────────────────────────────────────────────────────────────
insert into public.ad_campaigns (
  id, name, kind, status, payment_status, payment_method, starts_at, ends_at,
  priority, targeting, created_by_admin, created_by, activated_at
)
values
  ('f1e9a000-0000-4000-8000-000000000001', 'House: Free website', 'house', 'active', 'comp', 'comp',
   now() - interval '1 day', null, 0, '{}'::jsonb, true, 'seed', now()),
  ('f1e9a000-0000-4000-8000-000000000002', 'House: Bookings 24/7', 'house', 'active', 'comp', 'comp',
   now() - interval '1 day', null, 0, '{}'::jsonb, true, 'seed', now()),
  ('f1e9a000-0000-4000-8000-000000000003', 'House: Be discovered', 'house', 'active', 'comp', 'comp',
   now() - interval '1 day', null, 0, '{}'::jsonb, true, 'seed', now())
on conflict (id) do nothing;

insert into public.ad_creatives (campaign_id, title, body, cta_text, image_url, destination_type, destination, active)
select v.campaign_id::uuid, v.title, v.body, v.cta_text, null, 'internal', '/signup', true
from (values
  ('f1e9a000-0000-4000-8000-000000000001', 'Your business deserves a website', 'Get a free professional website on Five9. No code, no monthly fee.', 'Create free page'),
  ('f1e9a000-0000-4000-8000-000000000002', 'Take bookings 24/7', 'Share one link. Let customers book and pay you from anywhere.', 'Get started free'),
  ('f1e9a000-0000-4000-8000-000000000003', 'Get discovered on Five9', 'Join Nigerian businesses growing with a free Five9 website.', 'Join free')
) as v(campaign_id, title, body, cta_text)
where not exists (select 1 from public.ad_creatives ac where ac.campaign_id = v.campaign_id::uuid);

-- ─────────────────────────────────────────────────────────────────────────────
-- RLS: new tables are backend-only (service role bypasses RLS)
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.ad_packages enable row level security;
alter table public.advertisers enable row level security;
alter table public.advertiser_otps enable row level security;
alter table public.ad_campaigns enable row level security;
alter table public.ad_creatives enable row level security;
alter table public.ad_restrictions enable row level security;
alter table public.ad_events enable row level security;
alter table public.ad_stats_daily enable row level security;
alter table public.ad_free_orders enable row level security;
alter table public.job_runs enable row level security;