const P: i64 = 1_000_003;

pub fn power_mod(base: i64, exponent: i64) -> i64 {
    let m = P as i32;
    let (mut result, mut square, mut e) = (1i32, (base % P) as i32, exponent);
    while e > 0 {
        if e % 2 == 1 {
            result = result * square % m;
        }
        square = square * square % m;
        e /= 2;
    }
    result as i64
}
