import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"

import {
  deleteFoodImage,
  fetchImageFromUrl,
  uploadFoodImage,
} from "@/lib/api/images"
import {
  findPhotos,
  getPhotoCredit,
  pickPhoto,
  suggestPhotoWords,
} from "@/lib/api/photos"

import { toastError } from "@/lib/toast"

import { foodKeys, photoKeys } from "./keys"

function invalidateFor(qc: ReturnType<typeof useQueryClient>, id: number) {
  void qc.invalidateQueries({ queryKey: foodKeys.detail(id) })
  void qc.invalidateQueries({ queryKey: foodKeys.lists() })
}

export function useUploadImage() {
  const qc = useQueryClient()
  const { t } = useTranslation()
  return useMutation({
    mutationFn: ({ id, file }: { id: number; file: Blob }) =>
      uploadFoodImage(id, file),
    onSuccess: (_, { id }) => invalidateFor(qc, id),
    onError: (err) => toastError(err, t),
  })
}

export function useDeleteImage() {
  const qc = useQueryClient()
  const { t } = useTranslation()
  return useMutation({
    mutationFn: ({ id }: { id: number }) => deleteFoodImage(id),
    onSuccess: (_, { id }) => invalidateFor(qc, id),
    onError: (err) => toastError(err, t),
  })
}

export function useFetchImageFromUrl() {
  return useMutation({
    mutationFn: ({ url }: { url: string }) => fetchImageFromUrl(url),
  })
}

/** Photos for `query`, or for the recipe's name when it is empty. */
export function usePhotoOptions(id: number, query: string) {
  return useQuery({
    queryKey: photoKeys.options(id, query),
    queryFn: () => findPhotos(id, query),
    staleTime: Infinity,
    // The sheet shows the error with its own Try again.
    retry: false,
  })
}

export function useSuggestPhotoWords() {
  return useMutation({ mutationFn: (id: number) => suggestPhotoWords(id) })
}

export function usePickPhoto() {
  const qc = useQueryClient()
  const { t } = useTranslation()
  return useMutation({
    mutationFn: ({ id, title }: { id: number; title: string }) =>
      pickPhoto(id, title),
    onSuccess: (_, { id }) => invalidateFor(qc, id),
    onError: (err) => toastError(err, t),
  })
}

export function usePhotoCredit(id: number) {
  return useQuery({
    queryKey: foodKeys.photoCredit(id),
    queryFn: () => getPhotoCredit(id),
  })
}
