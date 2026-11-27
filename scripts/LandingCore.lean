theorem add_zero_id (n : Nat) : n + 0 = n := by
  rfl

theorem apply_rule (P Q : Prop) (h : P → Q) (hp : P) : Q := by
  exact h hp

theorem flip_eq (h : a = b) : b = a := by
  rw [h]

example (P : Prop) (hp : P) : P := by
  exact hp

example : 2 + 2 = 4 := by
  rfl

example (P Q : Prop) : P → Q → P := by
  intro hp _ ; exact hp

example (P Q : Prop) : P ∧ Q → Q ∧ P := by
  intro h; exact ⟨h.2, h.1⟩

example (x : Nat) (h : x + 1 = 5) : x = 4 := by
  omega

example : ∀ n : Nat, 0 + n = n := by
  intro n; induction n with | zero => rfl | succ n ih => rw [Nat.add_succ, ih]
