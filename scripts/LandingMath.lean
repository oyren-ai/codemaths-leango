import Mathlib

example (a b : ℝ) : (a + b) ^ 2 = a ^ 2 + 2 * a * b + b ^ 2 := by
  ring

example : Nat.Prime 17 := by
  decide

-- u6-l1-e5
example (a b : ℝ) (h : a = b + 2) : a ^ 2 = b ^ 2 + 4 * b + 4 := by
  rw [h]
  guard_target = (b + 2) ^ 2 = b ^ 2 + 4 * b + 4
  sorry

-- u6-l3-e5
example (x : ℝ) (hx : x ≠ 0) : x * (1 / x) = 1 := by
  field_simp

-- u7-l1-e5
example (a b c : ℕ) (h : a ∣ b) : a ∣ b * c := by
  rcases h with ⟨k, rfl⟩
  guard_target = a ∣ a * k * c
  sorry

-- u7-l2-e5
example (A : Set α) : A ∪ ∅ = A := by
  ext x
  guard_target = x ∈ A ∪ ∅ ↔ x ∈ A
  sorry
