// A store filter can hide the manufacturer's card. This is a photo reference
// for the exact black model in api/data/market.json, never an additional offer.
export function catalogPhoto(id: string, title: string) {
  if (!/^jbl-tune-730bt(?:\.[0-9a-z]+)?$/.test(id) || title !== 'JBL Tune 730BT czarne') return
  return {
    store: 'JBL',
    url: 'https://pl.jbl.com/TUNE730BT.html',
    imageUrl: 'https://pl.jbl.com/dw/image/v2/AAUJ_PRD/on/demandware.static/-/Sites-masterCatalog_Harman/default/dw4734eebd/01.LS_JBL_Tune_730BT_Product_Image_Hero_Black.png?sw=537&sfrm=png',
  }
}
