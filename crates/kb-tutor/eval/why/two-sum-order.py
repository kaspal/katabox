def two_sum(nums: list[int], target: int) -> list[int]:
    seen: dict[int, int] = {}
    for i, n in enumerate(nums):
        seen[n] = i
        need = target - n
        if need in seen:
            return [seen[need], i]
    return []
