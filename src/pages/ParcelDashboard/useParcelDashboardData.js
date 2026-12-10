import { useState, useEffect, useCallback } from 'react';
import { 
    getBestSeller, getTopBrokers, getTopCustomers, 
    getOverDueSaleCount, getOverDuePurCount, getSalesByCountry,
    getTopPayable, getTopOutstanding, getTopOpenMemo, getTopOverdueSales, getTopOverduePurchases,
    getAllMemoOutLots
} from '../../services/ParcelDashboardService';

const getResponseData = (res) => {
    if (!res) return null;
    
    const hasSuccess = res.success !== undefined ? res.success : res.Success;
    if (hasSuccess) {
        const payload = res.data !== undefined ? res.data : res.Data;
        if (payload !== undefined) return payload;
    }
    
    if (res.data) {
        const innerSuccess = res.data.success !== undefined ? res.data.success : res.data.Success;
        if (innerSuccess) {
            const innerPayload = res.data.data !== undefined ? res.data.data : res.data.Data;
            if (innerPayload !== undefined) return innerPayload;
        }
        if (Array.isArray(res.data)) {
            return res.data;
        }
    }
    
    if (Array.isArray(res)) {
        return res;
    }
    
    return null;
};

const formatLocalYmd = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

export const buildDashboardPeriodParams = (periodValue) => {
    let month = "";
    let year = "";
    let tdate = "";
    let fromDate = "";
    let toDate = "";
    const today = new Date();
    const y = today.getFullYear();
    const m = today.getMonth();
    const d = today.getDate();

    if (periodValue === 'Today') {
        tdate = String(d);
        month = String(m + 1);
        year = String(y);
        fromDate = formatLocalYmd(today);
        toDate = fromDate;
    } else if (periodValue === 'Yesterday') {
        const yesterday = new Date(y, m, d - 1);
        tdate = String(yesterday.getDate());
        month = String(yesterday.getMonth() + 1);
        year = String(yesterday.getFullYear());
        fromDate = formatLocalYmd(yesterday);
        toDate = fromDate;
    } else if (periodValue === 'Week') {
        const day = today.getDay();
        const diffToMonday = day === 0 ? -6 : 1 - day;
        const first = new Date(y, m, d + diffToMonday);
        const last = new Date(first.getFullYear(), first.getMonth(), first.getDate() + 6);
        fromDate = formatLocalYmd(first);
        toDate = formatLocalYmd(last);
        tdate = JSON.stringify({ start: fromDate, end: toDate });
    } else if (periodValue === 'Last Week') {
        const day = today.getDay();
        const diffToMonday = day === 0 ? -6 : 1 - day;
        const thisWeekMonday = new Date(y, m, d + diffToMonday);
        const lastWeekMonday = new Date(thisWeekMonday.getFullYear(), thisWeekMonday.getMonth(), thisWeekMonday.getDate() - 7);
        const lastWeekSunday = new Date(lastWeekMonday.getFullYear(), lastWeekMonday.getMonth(), lastWeekMonday.getDate() + 6);
        fromDate = formatLocalYmd(lastWeekMonday);
        toDate = formatLocalYmd(lastWeekSunday);
        tdate = JSON.stringify({ start: fromDate, end: toDate });
    } else if (periodValue === 'Month') {
        month = String(m + 1);
        year = String(y);
        fromDate = formatLocalYmd(new Date(y, m, 1));
        toDate = formatLocalYmd(new Date(y, m + 1, 0));
    } else if (periodValue === 'Last Month') {
        const lastMonthFirst = new Date(y, m - 1, 1);
        const lastMonthLast = new Date(y, m, 0);
        month = String(lastMonthFirst.getMonth() + 1);
        year = String(lastMonthFirst.getFullYear());
        fromDate = formatLocalYmd(lastMonthFirst);
        toDate = formatLocalYmd(lastMonthLast);
    } else if (periodValue === 'Quarter') {
        const qStartMonth = Math.floor(m / 3) * 3;
        const qStart = new Date(y, qStartMonth, 1);
        const qEnd = new Date(y, qStartMonth + 3, 0);
        fromDate = formatLocalYmd(qStart);
        toDate = formatLocalYmd(qEnd);
        tdate = JSON.stringify({ start: fromDate, end: toDate });
    } else if (periodValue === 'Year') {
        year = String(y);
        fromDate = `${y}-01-01`;
        toDate = `${y}-12-31`;
    }

    return { month, year, tdate, fromDate, toDate };
};

export const useParcelDashboardData = () => {
    const [filterDate, setFilterDate] = useState({ value: 'Year', label: 'Year' });
    const [bestSeller, setBestSeller] = useState(null);
    const [overdueSaleCount, setOverdueSaleCount] = useState(0);
    const [overduePurCount, setOverduePurCount] = useState(0);
    const [topBrokers, setTopBrokers] = useState([]);
    const [topCustomers, setTopCustomers] = useState([]);
    const [countrySales, setCountrySales] = useState([]);
    const [topOpenMemo, setTopOpenMemo] = useState([]);
    const [topOutstanding, setTopOutstanding] = useState([]);
    const [topPayable, setTopPayable] = useState([]);
    const [topOverdue, setTopOverdue] = useState([]);
    const [topOverduePur, setTopOverduePur] = useState([]);
    const [memoOutLots, setMemoOutLots] = useState([]);
    const [loading, setLoading] = useState(true);

    const fetchData = useCallback(async () => {
        try {
            setLoading(true);
            
            const { month, year, tdate } = buildDashboardPeriodParams(filterDate.value);

            const unwrap = (settled) => (settled?.status === 'fulfilled' ? getResponseData(settled.value) : null);

            const [
                bestSellerRes, overdueSaleRes, overduePurRes, brokersRes, 
                customersRes, countryRes, openMemoRes, outstandingRes, 
                payableRes, overdueRes, overduePurDetailRes, memoOutLotsRes
            ] = await Promise.allSettled([
                getBestSeller(month, year, tdate),
                getOverDueSaleCount(),
                getOverDuePurCount(),
                getTopBrokers(month, year, tdate),
                getTopCustomers(month, year, tdate),
                getSalesByCountry(month, year, tdate),
                getTopOpenMemo(month, year, tdate),
                getTopOutstanding(month, year, tdate),
                getTopPayable(month, year, tdate),
                getTopOverdueSales(month, year, tdate),
                getTopOverduePurchases(month, year, tdate),
                getAllMemoOutLots(month, year, tdate)
            ]);

            const bestSellerData = unwrap(bestSellerRes);
            if (bestSellerData && bestSellerData.length > 0) {
                setBestSeller(bestSellerData[0]);
            } else {
                setBestSeller(null);
            }

            const overdueSaleData = unwrap(overdueSaleRes);
            if (overdueSaleData && overdueSaleData.length > 0) {
                setOverdueSaleCount(Number(overdueSaleData[0].overDueInvoice || overdueSaleData[0].overdueInvoice || overdueSaleData[0].overdueInvoiceCount) || 0);
            } else {
                setOverdueSaleCount(0);
            }

            const overduePurData = unwrap(overduePurRes);
            if (overduePurData && overduePurData.length > 0) {
                setOverduePurCount(Number(overduePurData[0].overDueInvoice || overduePurData[0].overdueInvoice || overduePurData[0].overdueInvoiceCount) || 0);
            } else {
                setOverduePurCount(0);
            }

            setTopBrokers(unwrap(brokersRes) || []);
            setTopCustomers(unwrap(customersRes) || []);
            setCountrySales(unwrap(countryRes) || []);
            setTopOpenMemo(unwrap(openMemoRes) || []);
            setTopOutstanding(unwrap(outstandingRes) || []);
            setTopPayable(unwrap(payableRes) || []);
            setTopOverdue(unwrap(overdueRes) || []);
            setTopOverduePur(unwrap(overduePurDetailRes) || []);
            setMemoOutLots(unwrap(memoOutLotsRes) || []);
            
        } catch (error) {
            console.error("Error fetching parcel dashboard data", error);
        } finally {
            setLoading(false);
        }
    }, [filterDate]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const handleFilterChange = (selectedOption) => {
        setFilterDate(selectedOption);
    };

    return {
        filterDate,
        bestSeller,
        overdueSaleCount,
        overduePurCount,
        topBrokers,
        topCustomers,
        countrySales,
        topOpenMemo,
        topOutstanding,
        topPayable,
        topOverdue,
        topOverduePur,
        memoOutLots,
        loading,
        handleFilterChange,
        refreshData: fetchData
    };
};
