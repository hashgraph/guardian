
export class DataBaseUtils {
    public static pageParams(
        pageSize: string | number | undefined,
        pageIndex: string | number | undefined,
        limit: number = 100,
        orderField: string,
        orderDir: string
    ): {
        order: { [x: string]: string },
        orderBy: { [x: string]: string },
        aggregateOrderBy?: { [x: string]: string },
        limit: number,
        offset: number
    } {
        const otherOptions: any = { limit, offset: 0, order: {} };
        if (orderField && orderDir) {
            otherOptions.order[orderField] = orderDir;
            otherOptions.orderBy = {};
            otherOptions.orderBy[orderField] = typeof orderDir === 'string' && orderDir.toUpperCase() !== 'ASC' ? 'DESC' : orderDir;
            otherOptions.aggregateOrderBy = {};
            otherOptions.aggregateOrderBy[orderField] = orderDir === 'ASC' ? 1 : -1;
        }
        let _pageSize: number;
        let _pageIndex: number;
        if (typeof pageSize === 'number') {
            _pageSize = pageSize;
        } else if (typeof pageSize === 'string') {
            _pageSize = parseInt(pageSize, 10);
        } else {
            return otherOptions;
        }
        if (typeof pageIndex === 'number') {
            _pageIndex = pageIndex;
        } else if (typeof pageIndex === 'string') {
            _pageIndex = parseInt(pageIndex, 10);
        } else {
            return otherOptions;
        }
        if (Number.isFinite(_pageSize) && _pageSize) {
            otherOptions.limit = Math.min(limit, _pageSize);
        }
        if (Number.isFinite(_pageIndex)) {
            otherOptions.offset = _pageIndex * otherOptions.limit;
        }
        return otherOptions;
    }
}
