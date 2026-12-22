declare const __STABLE_REF_DEMO__: boolean;
// Static replacement works in bundlers. Fail closed if no mode is available.
function development() {
    try {
        return (
            process.env.NODE_ENV === 'development' ||
            process.env.NODE_ENV === 'test'
        );
    } catch {
        return false;
    }
}
export const enabled =
    (typeof __STABLE_REF_DEMO__ !== 'undefined' && __STABLE_REF_DEMO__) ||
    development();
