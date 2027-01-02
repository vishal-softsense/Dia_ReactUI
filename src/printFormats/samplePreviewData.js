const sampleItems = [
  {
    Lotno: "S-1001",
    lotNo: "S-1001",
    ItemName: "ROUND 1.02 D VS1 EX EX EX NONE GIA",
    Description: "ROUND 1.02 D VS1",
    Pcs: 1,
    Qty: 1,
    Carats: 1.02,
    weight: 1.02,
    StockType: "Diamond",
    Rate: 5200,
    Amount: 5304,
    MasterCurrencyAmount: 5304,
    ShapeId: "RBC",
    SizeId: "4.00 X 2.50",
    ColorId: "D",
    ClarityId: "VS1",
    PropId: "EX",
    PolishId: "EX",
    SymId: "EX",
    FLId: "NON",
    CertId: "GIA",
    CertificateNo: "1234567890",
    Back: "2.00",
    Rap: 5400,
    MRP: 5400,
    PMRPDown: 2.00,
    MemoNo: "M-501",
    ReturnCarats: 0,
    IssueCarats: 0
  },
  {
    Lotno: "S-1002",
    lotNo: "S-1002",
    ItemName: "PRINCESS 0.71 F VVS2 VG EX VG FNT GIA",
    Description: "PRINCESS 0.71 F VVS2",
    Pcs: 1,
    Qty: 1,
    Carats: 0.71,
    weight: 0.71,
    StockType: "Diamond",
    Rate: 3100,
    Amount: 2201,
    MasterCurrencyAmount: 2201,
    ShapeId: "PR",
    SizeId: "3.50 X 2.50",
    ColorId: "F",
    ClarityId: "VVS2",
    PropId: "VG",
    PolishId: "EX",
    SymId: "VG",
    FLId: "FNT",
    CertId: "GIA",
    CertificateNo: "2345678901",
    Back: "0.00",
    ReturnCarats: 0,
    IssueCarats: 0
  },
  {
    Lotno: "S-1003",
    lotNo: "S-1003",
    ItemName: "OVAL 1.51 G VS2 EX EX EX NONE IGI",
    Description: "OVAL 1.51 G VS2",
    Pcs: 1,
    Qty: 1,
    Carats: 1.51,
    weight: 1.51,
    Rate: 4100,
    Amount: 6191,
    MasterCurrencyAmount: 6191,
    ShapeId: "OV",
    SizeId: "2.50 X 1.50",
    ColorId: "G",
    ClarityId: "VS2",
    PropId: "EX",
    PolishId: "EX",
    SymId: "EX",
    FLId: "NON",
    CertId: "IGI",
    CertificateNo: "3456789012",
    Back: "1.50",
    ReturnCarats: 0,
    IssueCarats: 0
  }
];

export function getPrintFormatSample(moduleKey) {
  const header = {
    InvNo: "SAMPLE-001",
    invNo: "SAMPLE-001",
    BillNo: "B-101",
    TrnDate: new Date().toISOString(),
    trnDate: new Date().toISOString(),
    DueDays: 30,
    PartyName: "Sample Buyer LLC",
    partyName: "Sample Buyer LLC",
    BrokerName: "DIRECT",
    AddressLine1: "1200 Diamond Plaza",
    AddressLine2: "Suite 400",
    AddressLine3: "New York, NY 10001",
    ShipVia: "FedEx",
    Tracking: "TRACK-SAMPLE",
    SalesPersons: "Sample Sales",
    Attendee: "John Sample",
    PlusMinusAmount: 0,
    BaseRate: 1,
    FinalAmount: 13696,
    Information: "Sample goods delivered for examination and inspection only. This is a preview using sample records."
  };

  const isJewModule = typeof moduleKey === "string" && moduleKey.startsWith("jew");
  if (isJewModule) {
    const jewHeader = {
      ...header,
      bnm: "Sample Bank NA",
      BankAccNo: "1234567890",
      ABARoutingNumber: "021000021",
      SwiftCode: "CHASUS33",
      ZelleID: "payments@sample.com",
      InvFeesDescription:
        moduleKey === "jewSale"
          ? "ALL RETURNS AFTER 10DAYS OF INVOICE DATE WILL INCURE 10% RESTOCKING FEES."
          : "",
      FinalAmount: 6850
    };
    const jewItems = [
      {
        Lotno: "JW-1001",
        StockNo: "JW-1001",
        ItemName: "JW-1001 14KT WHITE GOLD SOLITAIRE RING",
        Description: "JW-1001 14KT WHITE GOLD SOLITAIRE RING",
        Pcs: 1,
        Qty: 1,
        GrossWeight: 4.25,
        TotalDiamondCarat: 1.5,
        StockType: "Jewellery",
        Rate: 3250,
        PricePerCarat: 3250,
        Amount: 3250,
        MasterCurrencyAmount: 3250,
        Status: "Open",
        SpCarats: 0,
        ReturnCarats: 0
      },
      {
        Lotno: "JW-1002",
        StockNo: "JW-1002",
        ItemName: "JW-1002 18KT YELLOW GOLD TENNIS BRACELET",
        Description: "JW-1002 18KT YELLOW GOLD TENNIS BRACELET",
        Pcs: 1,
        Qty: 1,
        GrossWeight: 9.8,
        TotalDiamondCarat: 4.0,
        StockType: "Jewellery",
        Rate: 3600,
        PricePerCarat: 3600,
        Amount: 3600,
        MasterCurrencyAmount: 3600,
        Status: "Open",
        SpCarats: 0,
        ReturnCarats: 0
      }
    ];
    return {
      data: jewHeader,
      items: jewItems,
      totals: { qty: 2, wt: 5.5, grossWt: 14.05, tdc: 5.5, amount: 6850, masterAmount: 6850 },
      moduleKey
    };
  }

  const isMixWithJewellery = moduleKey === "mixMemo" || moduleKey === "mixSale";
  const items = isMixWithJewellery
    ? sampleItems.map((it, idx) =>
        idx === 2
          ? { ...it, StockType: "Jewellery", GrossWeight: 5.4, TotalDiamondCarat: 1.51 }
          : { ...it, StockType: "Diamond" }
      )
    : sampleItems;
  const totals = {
    qty: 3,
    wt: 3.24,
    ...(isMixWithJewellery ? { grossWt: 5.4, tdc: 1.51 } : {}),
    amount: 13696,
    masterAmount: 13696
  };

  return { data: header, items, totals, moduleKey };
}
